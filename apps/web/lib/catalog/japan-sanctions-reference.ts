/** Owner-provided reference image, transcribed without granting export eligibility.
 * Original rows and limitations: docs/operations/2026-12-01-japan-sanctions-reference.json.
 * This module is display data only; do not use it to alter admission, prices or restrictions.
 */
export type JapanMildHybridReferenceRow = { brand: string; model: string; bodyCodes: readonly string[] };
export const JAPAN_MHV_CUSTOMS_URL = "https://www.customs.go.jp/tariff/kaisetu/data/87r.pdf";
export const JAPAN_EXPORT_FAQ_URL = "https://www.meti.go.jp/policy/external_economy/trade_control/02_export/17_russia/qa.html";
export const japanMildHybridReference: readonly JapanMildHybridReferenceRow[] = [
  {
    "brand": "AUDI",
    "model": "A3",
    "bodyCodes": [
      "3AA-GYDLA"
    ]
  },
  {
    "brand": "AUDI",
    "model": "Q3",
    "bodyCodes": [
      "3AA-F3DFY"
    ]
  },
  {
    "brand": "HONDA",
    "model": "CR-Z MHV",
    "bodyCodes": [
      "ZF1"
    ]
  },
  {
    "brand": "HONDA",
    "model": "CR-Z MHV",
    "bodyCodes": [
      "ZF2"
    ]
  },
  {
    "brand": "HONDA",
    "model": "FIT HYBRID",
    "bodyCodes": [
      "GP4"
    ]
  },
  {
    "brand": "HONDA",
    "model": "INSIGHT HYBRID",
    "bodyCodes": [
      "ZE3"
    ]
  },
  {
    "brand": "MAZDA",
    "model": "FLAIR",
    "bodyCodes": [
      "MJ55S",
      "MM53S",
      "MJ44S",
      "MJ95S"
    ]
  },
  {
    "brand": "MAZDA",
    "model": "FLAIR CROSSOVER",
    "bodyCodes": [
      "MS41S",
      "MS52S",
      "MS92S"
    ]
  },
  {
    "brand": "MAZDA",
    "model": "FLAIR WAGON",
    "bodyCodes": [
      "MM42S",
      "MM54S",
      "MM94S"
    ]
  },
  {
    "brand": "MAZDA",
    "model": "CAROL",
    "bodyCodes": [
      "HB97S"
    ]
  },
  {
    "brand": "MITSUBISHI",
    "model": "EK X SPACE (DELICA MINI)",
    "bodyCodes": [
      "B38A"
    ]
  },
  {
    "brand": "MITSUBISHI",
    "model": "EK SPACE (DELICA MINI)",
    "bodyCodes": [
      "B35A"
    ]
  },
  {
    "brand": "MITSUBISHI",
    "model": "EK SPACE (DELICA MINI)",
    "bodyCodes": [
      "B34A",
      "B37A"
    ]
  },
  {
    "brand": "MITSUBISHI",
    "model": "DELICA D:2",
    "bodyCodes": [
      "MB36S",
      "MB37S"
    ]
  },
  {
    "brand": "MITSUBISHI",
    "model": "EK-X MHV",
    "bodyCodes": [
      "B34W",
      "B35W",
      "B37W",
      "B38W"
    ]
  },
  {
    "brand": "NISSAN",
    "model": "Dayz MHV",
    "bodyCodes": [
      "B44W",
      "B45W",
      "B47W",
      "B48W"
    ]
  },
  {
    "brand": "NISSAN",
    "model": "Roox MHV",
    "bodyCodes": [
      "B44A",
      "B45A",
      "B47A",
      "B48A"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "ALTO",
    "bodyCodes": [
      "HA97S"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "HUSTLER",
    "bodyCodes": [
      "MR41S",
      "MR52S",
      "MR92S"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "IGNIS",
    "bodyCodes": [
      "FF21S"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "SOLIO",
    "bodyCodes": [
      "MA36S",
      "MA37S",
      "MAD7S"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "SPACIA",
    "bodyCodes": [
      "MK42S",
      "MK53S",
      "MK54S",
      "MK94S"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "SWIFT",
    "bodyCodes": [
      "ZD53S",
      "ZC53S",
      "ZDEDS"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "WAGON R",
    "bodyCodes": [
      "MH55S",
      "MH44S",
      "MH95S"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "WAGON R SMILE",
    "bodyCodes": [
      "MX91S"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "FRONX",
    "bodyCodes": [
      "WEB3S",
      "WDB3S"
    ]
  },
  {
    "brand": "SUZUKI",
    "model": "XBEE",
    "bodyCodes": [
      "MN71S",
      "MND1S"
    ]
  },
  {
    "brand": "MERCEDES-BENZ",
    "model": "A-CLASS",
    "bodyCodes": [
      "5AA-177084"
    ]
  },
  {
    "brand": "MERCEDES-BENZ",
    "model": "B-CLASS",
    "bodyCodes": [
      "5AA-247084"
    ]
  },
  {
    "brand": "MERCEDES-BENZ",
    "model": "C-CLASS",
    "bodyCodes": [
      "205077",
      "205078",
      "205277",
      "205277C"
    ]
  },
  {
    "brand": "MERCEDES-BENZ",
    "model": "E-CLASS",
    "bodyCodes": [
      "213077C",
      "213078C",
      "213277C",
      "213278C"
    ]
  },
  {
    "brand": "MERCEDES-BENZ",
    "model": "CLA-CLASS",
    "bodyCodes": [
      "5AA-118384M"
    ]
  },
  {
    "brand": "MERCEDES-BENZ",
    "model": "GLA-CLASS",
    "bodyCodes": [
      "4AA-247784M"
    ]
  },
  {
    "brand": "MERCEDES-BENZ",
    "model": "GLB-CLASS",
    "bodyCodes": [
      "4AA-247684M"
    ]
  },
  {
    "brand": "VOLKSWAGEN",
    "model": "GOLF",
    "bodyCodes": [
      "3AA-CDDLA",
      "3AA-CDDFY"
    ]
  },
  {
    "brand": "VOLKSWAGEN",
    "model": "GOLV VARIANT",
    "bodyCodes": [
      "3AA-CDDFYV",
      "3AA-CDDLAV"
    ]
  }
];

export const japanMildHybridReferenceNotes: readonly string[] = [
  "Автомобили Suzuki с объемом двигателя до 660 см³ не имеют полного гибрида, а только Mild Hybrid.",
  "Автомобили Mild Hybrid с мотором WA05A — экспорт разрешен.",
  "Гибридные автомобили с мотором PB05A — экспорт запрещен.",
  "Важно! У некоторых автомобилей может быть другая комплектация, которая является полным гибридом с мотором PB05A. Модель двигателя указывается в документах сразу после модели автомобиля.",
  "Примеры:",
  "MB46S DELICA D:2 MITSUBISHI PB05A (Экспорт запрещен)",
  "MA46S SOLIO SUZUKI PB05A (Экспорт запрещен)",
  "ZC43S SWIFT SUZUKI PB05A (Экспорт запрещен)"
];
