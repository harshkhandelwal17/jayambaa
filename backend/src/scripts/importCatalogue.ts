import fs from 'fs';
import path from 'path';
import { connectDB, disconnectDB } from '../config/db';
import { Category } from '../models/Category';
import { CapColour } from '../models/CapColour';
import { CapType } from '../models/CapType';
import { Accessory } from '../models/Accessory';
import { Product } from '../models/Product';
import { Settings } from '../models/Settings';

interface CatalogueImportFile {
  capColours: Array<{ code: string; name: string; catalogueLabel: string; hex: string }>;
  categories: Array<{ slug: string; name: string; nameHi: string; sortOrder: number }>;
  entries: Array<{
    entryNumber: number;
    sourcePage: number;
    name: string;
    slug: string;
    modelCode: string;
    familyGroup: string;
    categorySlug: string;
    subcategory: string;
    bodyColours: string[];
    includedComponents: string[];
    excludedComponents?: string[];
    optionalAccessories: Array<{
      type: string;
      label: string;
      state: 'OPTIONAL_EXTRA' | 'REQUIRES_ADMIN_CONFIRMATION' | 'OPTIONAL' | 'MANDATORY' | 'INCLUDED_BY_DEFAULT';
      flatPricePaise?: number;
      priceByCapacityPaise?: Record<string, number>;
    }>;
    compatibleCapColours: string[];
    variants: Array<{
      capacity: number;
      unit: 'ml' | 'litre' | 'gm' | 'kg';
      label: string;
      variation?: string;
      colour: string;
      weightGm?: string;
      pricePaise: number;
      minPack: number;
      packingAmbiguous?: boolean;
    }>;
    restrictions: {
      madeToOrder: boolean;
      madeToOrderNote?: string;
      outOfMpOnly: boolean;
      restrictedNote?: string;
      dualNeck: boolean;
      withoutInner?: boolean;
    };
    verificationStatus: 'verified' | 'needs_review';
    reviewNotes: string[];
  }>;
}

export async function runCatalogueImport(importFilePath?: string) {
  const filePath = importFilePath || path.resolve(__dirname, '../../../docs/catalogue_import.json');
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as CatalogueImportFile;

  await Settings.findOneAndUpdate({ key: 'GLOBAL' }, { $setOnInsert: { key: 'GLOBAL' } }, { upsert: true });

  // 1. Categories
  const categoryMap = new Map<string, string>();
  for (const cat of raw.categories) {
    const doc = await Category.findOneAndUpdate(
      { slug: cat.slug },
      { $set: { name: cat.name, nameHi: cat.nameHi, sortOrder: cat.sortOrder, isActive: true } },
      { new: true, upsert: true }
    );
    categoryMap.set(cat.slug, doc._id.toString());
  }

  // 2. Cap Colours
  const capColourMap = new Map<string, string>();
  for (let i = 0; i < raw.capColours.length; i++) {
    const col = raw.capColours[i];
    const doc = await CapColour.findOneAndUpdate(
      { code: col.code },
      {
        $set: {
          name: col.name,
          catalogueLabel: col.catalogueLabel,
          hex: col.hex,
          sortOrder: i + 1,
          isActive: true,
        },
      },
      { new: true, upsert: true }
    );
    capColourMap.set(col.code, doc._id.toString());
  }

  const allColourIds = Array.from(capColourMap.values());

  // 3. Default Cap Types
  const standardCap = await CapType.findOneAndUpdate(
    { code: 'STD_SCREW' },
    {
      $set: {
        name: 'Standard Screw Cap',
        nameHi: 'स्टैंडर्ड स्क्रू कैप',
        description: 'Tamper-evident HDPE screw cap',
        compatibleColourIds: allColourIds,
        isActive: true,
      },
    },
    { new: true, upsert: true }
  );

  const domCap = await CapType.findOneAndUpdate(
    { code: 'DOM_CAP' },
    {
      $set: {
        name: 'Dom / Dome Cap',
        nameHi: 'डोम कैप',
        description: 'Overcap dome lid for bottles & powder boxes',
        compatibleColourIds: allColourIds,
        isActive: true,
      },
    },
    { new: true, upsert: true }
  );

  // 4. Default Accessories
  const accessoryDefs = [
    { code: 'INNER_PLUG', type: 'INNER_PLUG', name: 'Inner Plug', nameHi: 'इनर प्लग', defaultPricePaise: 0 },
    { code: 'MEASUREMENT_CAP', type: 'MEASUREMENT_CAP', name: 'Measurement Cap', nameHi: 'मेज़रमेंट कैप', defaultPricePaise: 175 },
    { code: 'WAD', type: 'WAD', name: 'Wad', nameHi: 'वैड', defaultPricePaise: 50 },
    { code: 'FOIL', type: 'FOIL', name: 'Induction Foil', nameHi: 'फॉइल', defaultPricePaise: 25 },
    { code: 'INDUCTION_SEAL', type: 'INDUCTION_SEAL', name: 'Induction Seal', nameHi: 'इंडक्शन सील', defaultPricePaise: 50 },
    { code: 'DOM', type: 'DOM', name: 'Dom Cap', nameHi: 'डोम कैप', defaultPricePaise: 300 },
    { code: 'SPOON', type: 'SPOON', name: 'Measuring Spoon', nameHi: 'चम्मच', defaultPricePaise: 0 },
  ];

  const accessoryMap = new Map<string, string>();
  for (const acc of accessoryDefs) {
    const doc = await Accessory.findOneAndUpdate(
      { code: acc.code },
      { $set: { ...acc, isActive: true } },
      { new: true, upsert: true }
    );
    accessoryMap.set(acc.code, doc._id.toString());
  }

  // 5. Products (43 entries)
  let importedCount = 0;
  for (const entry of raw.entries) {
    const categoryId = categoryMap.get(entry.categorySlug);
    if (!categoryId) continue;

    const compatibleCapColourIds = entry.compatibleCapColours
      .map((code) => capColourMap.get(code))
      .filter((id): id is string => Boolean(id));

    const includedUpper = entry.includedComponents.map((c) => c.toUpperCase());
    const accessoryRules: Array<Record<string, unknown>> = [];

    if (includedUpper.some((c) => c.includes('INNER'))) {
      accessoryRules.push({
        accessoryId: accessoryMap.get('INNER_PLUG'),
        code: 'INNER_PLUG',
        label: 'Inner Plug',
        state: 'INCLUDED_BY_DEFAULT',
        pricePaise: 0,
        allowIndependentQty: false,
        requiresCap: false,
      });
    }
    if (includedUpper.some((c) => c.includes('SPOON'))) {
      accessoryRules.push({
        accessoryId: accessoryMap.get('SPOON'),
        code: 'SPOON',
        label: 'Measuring Spoon',
        state: 'INCLUDED_BY_DEFAULT',
        pricePaise: 0,
        allowIndependentQty: false,
        requiresCap: false,
      });
    }
    if (includedUpper.some((c) => c.includes('DOM'))) {
      accessoryRules.push({
        accessoryId: accessoryMap.get('DOM'),
        code: 'DOM',
        label: 'Dom Cap',
        state: 'INCLUDED_BY_DEFAULT',
        pricePaise: 0,
        allowIndependentQty: false,
        requiresCap: true,
      });
    }
    if (includedUpper.some((c) => c.includes('MEASUREMENT') || c.includes('ML CAP'))) {
      accessoryRules.push({
        accessoryId: accessoryMap.get('MEASUREMENT_CAP'),
        code: 'MEASUREMENT_CAP',
        label: 'Measurement Cap',
        state: 'INCLUDED_BY_DEFAULT',
        pricePaise: 0,
        allowIndependentQty: false,
        requiresCap: true,
      });
    }
    if (includedUpper.some((c) => c.includes('WAD'))) {
      accessoryRules.push({
        accessoryId: accessoryMap.get('WAD'),
        code: 'WAD',
        label: 'Wad',
        state: 'INCLUDED_BY_DEFAULT',
        pricePaise: 0,
        allowIndependentQty: false,
        requiresCap: true,
      });
    }

    for (const opt of entry.optionalAccessories || []) {
      if (accessoryRules.some((r) => r.code === opt.type)) continue;
      accessoryRules.push({
        accessoryId: accessoryMap.get(opt.type),
        code: opt.type,
        label: opt.label,
        state: opt.state,
        pricePaise: opt.flatPricePaise ?? 0,
        priceByCapacityPaise: opt.priceByCapacityPaise ?? {},
        allowIndependentQty: true,
        requiresCap: opt.type === 'MEASUREMENT_CAP' || opt.type === 'DOM',
      });
    }

    const variants = entry.variants.map((v) => {
      const varSuffix = v.variation ? `-${v.variation.replace(/\s+/g, '')}` : '';
      const variantKey = `${v.capacity}-${v.unit}-${v.colour}${varSuffix}`;
      return {
        variantKey,
        sku: `${entry.modelCode}-${v.capacity}${v.unit.toUpperCase()}-${v.colour.slice(0, 3).toUpperCase()}${varSuffix}`,
        capacity: v.capacity,
        unit: v.unit,
        label: v.label,
        variation: v.variation || '',
        bodyColour: v.colour,
        weightGm: v.weightGm || '',
        pricePaise: v.pricePaise,
        minOrderQty: v.minPack,
        piecesPerPack: v.minPack,
        packMultiples: v.minPack,
        altPackSizes: v.unit === 'ml' && (v.capacity === 250 || v.capacity === 100) ? [500, 1000] : [],
        allowCustomQty: false,
        packingAmbiguous: Boolean(v.packingAmbiguous),
        isActive: true,
      };
    });

    const usesDom = entry.categorySlug === 'powder-boxes' || entry.slug === 'bufro-missile';

    await Product.findOneAndUpdate(
      { slug: entry.slug },
      {
        $set: {
          name: entry.name,
          slug: entry.slug,
          modelCode: entry.modelCode,
          familyGroup: entry.familyGroup,
          categoryId,
          subcategory: entry.subcategory,
          bodyColours: entry.bodyColours,
          variants,
          compatibleCapTypeIds: usesDom ? [standardCap._id, domCap._id] : [standardCap._id],
          compatibleCapColourIds,
          includedComponents: entry.includedComponents,
          excludedComponents: entry.excludedComponents || [],
          accessoryRules,
          allowWithoutCap: entry.categorySlug !== 'powder-boxes',
          capMandatory: entry.categorySlug === 'powder-boxes',
          restrictions: {
            madeToOrder: entry.restrictions.madeToOrder,
            madeToOrderNote: entry.restrictions.madeToOrderNote || '',
            outOfMpOnly: entry.restrictions.outOfMpOnly,
            restrictedStates: entry.restrictions.outOfMpOnly ? ['Madhya Pradesh', 'MP'] : [],
            restrictedNote: entry.restrictions.restrictedNote || '',
            dualNeck: entry.restrictions.dualNeck,
          },
          sourcePage: entry.sourcePage,
          verificationStatus: entry.verificationStatus,
          reviewNotes: entry.reviewNotes,
          sortOrder: entry.entryNumber,
          isActive: true,
          isArchived: false,
        },
      },
      { new: true, upsert: true }
    );
    importedCount += 1;
  }

  return { importedCount };
}

if (require.main === module) {
  connectDB()
    .then(async () => {
      const res = await runCatalogueImport();
      console.log(`[Catalogue Import] Imported/updated ${res.importedCount} products.`);
      await disconnectDB();
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Catalogue Import Error]', err);
      process.exit(1);
    });
}
