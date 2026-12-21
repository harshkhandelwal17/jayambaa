import mongoose from 'mongoose';
import { Product, IProduct, IProductVariant } from '../models/Product';
import { CapColour } from '../models/CapColour';
import { CapType } from '../models/CapType';
import { ICustomer } from '../models/Customer';
import { CustomerPricing } from '../models/CustomerPricing';
import { Settings } from '../models/Settings';
import { ICapSplitItem, IOrderLineSnapshot, ISelectedAccessoryItem } from '../models/DraftOrder';
import { AppError } from '../utils/errors';
import { isMadhyaPradeshState } from '../utils/sanitize';

export interface ConfigureLineInput {
  lineId?: string;
  productId: string;
  variantKey: string;
  capRequired?: boolean;
  capTypeId?: string;
  capColourId?: string;
  secondaryCapColourId?: string;
  capSplit?: Array<{ capColourId: string; quantity: number }>;
  selectedAccessories?: Array<{ code: string; quantity?: number }>;
  quantityMode: 'PIECES' | 'PACKS';
  quantityValue: number; // pieces when PIECES, packs when PACKS
  itemNotes?: string;
}

export interface EffectivePricingPolicy {
  mode: 'HIDDEN' | 'CATALOGUE' | 'CUSTOMER_SPECIFIC' | 'ESTIMATED';
  showPrices: boolean;
}

export async function resolveEffectivePricingPolicy(customer?: ICustomer | null): Promise<EffectivePricingPolicy> {
  const settings = await Settings.findOne({ key: 'GLOBAL' }).lean();
  const globalMode = settings?.pricingVisibility || 'HIDDEN';
  const mode = customer && customer.pricingMode !== 'INHERIT' ? customer.pricingMode : globalMode;
  return {
    mode,
    showPrices: mode !== 'HIDDEN',
  };
}

export function isProductAllowedForCustomer(product: IProduct, customer?: ICustomer | null): { allowed: boolean; reason?: string } {
  if (!product.isActive || product.isArchived) {
    return { allowed: false, reason: 'This product is currently unavailable or archived.' };
  }
  if (!customer) {
    return { allowed: true };
  }
  const prodIdStr = product._id.toString();
  if (customer.blockedProductIds?.some((id) => id.toString() === prodIdStr)) {
    return { allowed: false, reason: 'This product is restricted for your account.' };
  }
  if (customer.allowedProductIds && customer.allowedProductIds.length > 0) {
    if (!customer.allowedProductIds.some((id) => id.toString() === prodIdStr)) {
      return { allowed: false, reason: 'Your account does not have access to this product.' };
    }
  }
  if (product.restrictions?.outOfMpOnly && isMadhyaPradeshState(customer.state)) {
    return {
      allowed: false,
      reason: `${product.name} is available only for supply outside Madhya Pradesh.`,
    };
  }
  return { allowed: true };
}

export function computeNearestValidQuantities(
  requestedPieces: number,
  variant: IProductVariant
): { valid: boolean; reason?: string; nearestLower?: number; nearestUpper?: number } {
  if (!Number.isInteger(requestedPieces) || requestedPieces <= 0) {
    return {
      valid: false,
      reason: 'Quantity must be a positive whole number.',
      nearestUpper: variant.minOrderQty,
    };
  }

  if (requestedPieces < variant.minOrderQty) {
    return {
      valid: false,
      reason: `Minimum order quantity for ${variant.label} is ${variant.minOrderQty} pieces.`,
      nearestUpper: variant.minOrderQty,
    };
  }

  if (variant.allowCustomQty) {
    return { valid: true };
  }

  const validMultiples = [variant.packMultiples, ...(variant.altPackSizes || [])].filter((n) => n > 0);
  const matchesAny = validMultiples.some((mult) => requestedPieces % mult === 0);

  if (!matchesAny) {
    const step = variant.packMultiples || variant.piecesPerPack;
    const lower = Math.max(variant.minOrderQty, Math.floor(requestedPieces / step) * step);
    const upper = Math.max(variant.minOrderQty, Math.ceil(requestedPieces / step) * step);
    return {
      valid: false,
      reason: `Quantity must be a multiple of packing size (${validMultiples.join(' or ')} pieces).`,
      nearestLower: lower <= requestedPieces && lower >= variant.minOrderQty ? lower : undefined,
      nearestUpper: upper,
    };
  }

  return { valid: true };
}

export async function validateAndBuildOrderLine(
  input: ConfigureLineInput,
  customer?: ICustomer | null
): Promise<IOrderLineSnapshot> {
  if (!mongoose.isValidObjectId(input.productId)) {
    throw new AppError('Invalid product ID', 400, 'INVALID_PRODUCT_ID');
  }

  const [product, pricingPolicy, capTypeDoc, capColourDoc, secondaryCapColourDoc] = await Promise.all([
    Product.findById(input.productId).lean(),
    resolveEffectivePricingPolicy(customer),
    input.capRequired !== false && input.capTypeId ? CapType.findById(input.capTypeId).lean() : Promise.resolve(null),
    input.capRequired !== false && input.capColourId ? CapColour.findById(input.capColourId).lean() : Promise.resolve(null),
    input.capRequired !== false && input.secondaryCapColourId
      ? CapColour.findById(input.secondaryCapColourId).lean()
      : Promise.resolve(null),
  ]);

  if (!product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }

  const access = isProductAllowedForCustomer(product as unknown as IProduct, customer);
  if (!access.allowed) {
    throw new AppError(access.reason || 'Product unavailable', 403, 'PRODUCT_RESTRICTED');
  }

  const variant = product.variants.find((v) => v.variantKey === input.variantKey && v.isActive);
  if (!variant) {
    throw new AppError('Selected product capacity/variant is unavailable', 400, 'VARIANT_UNAVAILABLE');
  }

  const piecesPerPack = variant.piecesPerPack || variant.minOrderQty;
  const requestedPieces =
    input.quantityMode === 'PACKS' ? Math.round(input.quantityValue * piecesPerPack) : Math.round(input.quantityValue);

  const qtyCheck = computeNearestValidQuantities(requestedPieces, variant);
  if (!qtyCheck.valid) {
    throw new AppError(qtyCheck.reason || 'Invalid quantity', 400, 'INVALID_QUANTITY', {
      nearestLower: qtyCheck.nearestLower,
      nearestUpper: qtyCheck.nearestUpper,
      minOrderQty: variant.minOrderQty,
      piecesPerPack,
    });
  }

  if (input.capRequired === false && (product.capMandatory || !product.allowWithoutCap)) {
    throw new AppError('Cap is mandatory for this product and cannot be removed', 400, 'CAP_MANDATORY');
  }
  const capRequired = input.capRequired !== false;

  if (capRequired && input.capTypeId) {
    if (
      !capTypeDoc ||
      (product.compatibleCapTypeIds.length > 0 &&
        !product.compatibleCapTypeIds.some((id) => id.toString() === capTypeDoc._id.toString()))
    ) {
      throw new AppError('Selected cap type is not compatible with this product', 400, 'INCOMPATIBLE_CAP_TYPE');
    }
  }

  let resolvedSecCapDoc = secondaryCapColourDoc;
  let resolvedCapSplit: ICapSplitItem[] = [];
  let effectiveCapColourDoc = capColourDoc;

  if (capRequired) {
    if (input.capSplit && input.capSplit.length > 0) {
      const mergedSplit = new Map<string, number>();
      for (const entry of input.capSplit) {
        if (!mongoose.isValidObjectId(entry.capColourId)) {
          throw new AppError('Invalid cap colour in split selection', 400, 'INVALID_CAP_COLOUR');
        }
        if (!Number.isInteger(entry.quantity) || entry.quantity < 1) {
          throw new AppError('Each split cap colour quantity must be at least 1', 400, 'INVALID_CAP_SPLIT');
        }
        mergedSplit.set(entry.capColourId, (mergedSplit.get(entry.capColourId) || 0) + entry.quantity);
      }

      const splitIds = Array.from(mergedSplit.keys());
      const splitDocs = await CapColour.find({ _id: { $in: splitIds }, isActive: true }).lean();
      const docById = new Map(splitDocs.map((d) => [d._id.toString(), d]));

      let splitTotal = 0;
      for (const [id, qty] of mergedSplit.entries()) {
        const doc = docById.get(id);
        if (!doc) {
          throw new AppError('One of the selected cap colours was not found', 400, 'CAP_COLOUR_NOT_FOUND');
        }
        if (
          product.compatibleCapColourIds.length > 0 &&
          !product.compatibleCapColourIds.some((cid) => cid.toString() === doc._id.toString())
        ) {
          throw new AppError(`${doc.name} cap is not compatible with this product`, 400, 'INCOMPATIBLE_CAP_COLOUR');
        }
        splitTotal += qty;
        resolvedCapSplit.push({
          capColourId: doc._id,
          capColourName: doc.name,
          capColourHex: doc.hex,
          quantity: qty,
        });
      }

      if (splitTotal !== requestedPieces) {
        throw new AppError(
          `Split cap quantities (${splitTotal}) must equal bottle quantity (${requestedPieces})`,
          400,
          'INVALID_CAP_SPLIT'
        );
      }

      effectiveCapColourDoc = docById.get(splitIds[0]) || null;
    } else {
      if (!input.capColourId) {
        throw new AppError('Please select a cap colour', 400, 'CAP_COLOUR_REQUIRED');
      }
      if (!capColourDoc || !capColourDoc.isActive) {
        throw new AppError('Selected cap colour not found', 400, 'CAP_COLOUR_NOT_FOUND');
      }
      if (
        product.compatibleCapColourIds.length > 0 &&
        !product.compatibleCapColourIds.some((id) => id.toString() === capColourDoc._id.toString())
      ) {
        throw new AppError('Selected cap colour is not compatible with this product', 400, 'INCOMPATIBLE_CAP_COLOUR');
      }
    }

    if (product.restrictions?.dualNeck) {
      if (!input.secondaryCapColourId) {
        resolvedSecCapDoc = effectiveCapColourDoc;
      }
      if (!resolvedSecCapDoc || !resolvedSecCapDoc.isActive) {
        throw new AppError('Secondary neck cap colour is invalid', 400, 'INVALID_SECONDARY_CAP_COLOUR');
      }
    } else {
      resolvedSecCapDoc = null;
    }
  }

  // Validate accessories
  const selectedMap = new Map<string, number>();
  for (const item of input.selectedAccessories || []) {
    selectedMap.set(item.code.toUpperCase(), item.quantity ?? requestedPieces);
  }

  const builtAccessories: ISelectedAccessoryItem[] = [];
  let extraAccessoryUnitPaise = 0;
  let extraAccessoryTotalPaise = 0;

  for (const rule of product.accessoryRules) {
    if (rule.state === 'NOT_COMPATIBLE') {
      if (selectedMap.has(rule.code)) {
        throw new AppError(`${rule.label} is not compatible with ${product.name}`, 400, 'INCOMPATIBLE_ACCESSORY');
      }
      continue;
    }

    if (rule.requiresCap && !capRequired) {
      continue; // auto-exclude cap-dependent accessories when Without Cap is chosen
    }

    const isMandatoryOrIncluded = rule.state === 'MANDATORY' || rule.state === 'INCLUDED_BY_DEFAULT';
    const isSelected = isMandatoryOrIncluded || selectedMap.has(rule.code);
    if (!isSelected) continue;

    let qty = requestedPieces;
    if (!isMandatoryOrIncluded && rule.allowIndependentQty && selectedMap.has(rule.code)) {
      const candidate = selectedMap.get(rule.code)!;
      if (!Number.isInteger(candidate) || candidate < 1) {
        throw new AppError(`Invalid quantity for ${rule.label}`, 400, 'INVALID_ACCESSORY_QTY');
      }
      qty = candidate;
    }

    // Never double-charge included/mandatory components
    let unitPricePaise = 0;
    if (rule.state === 'OPTIONAL_EXTRA') {
      const capKey = `${variant.capacity} ${variant.unit}`;
      const capKeyAlt = variant.label;
      unitPricePaise =
        rule.priceByCapacityPaise?.[capKey] ??
        rule.priceByCapacityPaise?.[capKeyAlt] ??
        rule.pricePaise ??
        0;
    }

    const lineTotal = unitPricePaise * qty;
    if (qty === requestedPieces) {
      extraAccessoryUnitPaise += unitPricePaise;
    }
    extraAccessoryTotalPaise += lineTotal;

    builtAccessories.push({
      code: rule.code,
      label: rule.label,
      state: rule.state,
      quantity: qty,
      unitPricePaise,
      lineTotalPaise: lineTotal,
    });
  }

  // Ensure client didn't send an unknown/unconfigured accessory code
  for (const code of selectedMap.keys()) {
    if (!product.accessoryRules.some((r) => r.code === code)) {
      throw new AppError(`Accessory ${code} is not compatible with ${product.name}`, 400, 'INCOMPATIBLE_ACCESSORY');
    }
  }

  // Resolve unit price (authoritative backend pricing consistent with catalogue display)
  let baseUnitPricePaise = variant.pricePaise;
  if (customer && pricingPolicy.mode === 'CUSTOMER_SPECIFIC') {
    const customPrice = await CustomerPricing.findOne({
      customerId: customer._id,
      productId: product._id,
      variantKey: variant.variantKey,
    }).lean();
    if (customPrice) {
      baseUnitPricePaise = customPrice.pricePaise;
    }
  }

  const unitPricePaise = baseUnitPricePaise + extraAccessoryUnitPaise;
  const lineTotalPaise = baseUnitPricePaise * requestedPieces + extraAccessoryTotalPaise;

  const productImage =
    variant.imageUrl ||
    product.images?.byBodyColour?.[variant.bodyColour] ||
    product.images?.byCapacity?.[`${variant.capacity} ${variant.unit}`] ||
    product.images?.main ||
    '';

  return {
    lineId: input.lineId || new mongoose.Types.ObjectId().toString(),
    productId: product._id,
    productName: product.name,
    productSlug: product.slug,
    modelCode: product.modelCode,
    productImage,
    variantKey: variant.variantKey,
    sku: variant.sku,
    capacity: variant.capacity,
    unit: variant.unit,
    capacityLabel: variant.label,
    variation: variant.variation || '',
    bodyColour: variant.bodyColour,
    capRequired,
    capTypeId: capTypeDoc?._id,
    capTypeName: capTypeDoc?.name || (capRequired ? 'Standard Cap' : ''),
    capColourId: effectiveCapColourDoc?._id,
    capColourName:
      resolvedCapSplit.length > 1
        ? resolvedCapSplit.map((s) => `${s.capColourName} (${s.quantity})`).join(' + ')
        : effectiveCapColourDoc?.name || '',
    capColourHex: effectiveCapColourDoc?.hex || '',
    capColourImage: effectiveCapColourDoc?.imageUrl || '',
    secondaryCapColourId: resolvedSecCapDoc?._id,
    secondaryCapColourName: resolvedSecCapDoc?.name || '',
    secondaryCapColourHex: resolvedSecCapDoc?.hex || '',
    capSplit: resolvedCapSplit,
    includedComponents: product.includedComponents,
    accessories: builtAccessories,
    quantityMode: input.quantityMode,
    packCount: Math.max(1, Math.round(requestedPieces / piecesPerPack)),
    piecesPerPack,
    quantityPieces: requestedPieces,
    unitPricePaise,
    lineTotalPaise,
    itemNotes: input.itemNotes || '',
  };
}
