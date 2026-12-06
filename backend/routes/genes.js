import express from "express";
import geneModel from "../models/gene.js";
import Promoter_hMSC from "../models/promoter_hMSC.js";
import Promoter_OB from "../models/promoter_OB.js";
import Promoter_OC from "../models/promoter_OC.js";
import Promoter_MB from "../models/promoter_MB.js";
import Promoter_MT from "../models/promoter_MT.js";
import Disease2variant from "../models/disease2variant.js";
import VariantModel from "../models/variant.js";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// helper function

const CELLTYPES = ["hMSC", "Osteoblast", "Osteocyte", "Myoblast", "Myotube"];

// match a gene symbol as a whole entry of a gene list separated by commas, semicolons or
// slashes, so that e.g. "ST7" doesn't also match "ST7-AS1", "ST7L" or "CST7"
const geneListRegex = (gene) =>
  new RegExp(
    `(^|[,;/]\\s*)${gene.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s*[,;/]|$)`,
    "i"
  );

// a field counts as missing when it is "NA" or left out of the document
const isPresent = (value) => Boolean(value) && value !== "NA";

// find the relative promoter based on the celltype
const getPromoterData = async (celltype, gene) => {
  let genes;

  // if (celltype === "hMSC") {
  //     // gene is an array with single element
  //     genes = await Promoter_hMSC.find({Gene: `${gene[0]["Gene_Name"]}`})
  // } else if (celltype === "Osteoblast") {
  //     genes = await Promoter_OB.find({Gene: `${gene[0]["Gene_Name"]}`})
  // } else {
  //     genes = await Promoter_OC.find({Gene: `${gene[0]["Gene_Name"]}`})
  // }
  if (celltype === "hMSC") {
    genes = await Promoter_hMSC.find({ Gene: `${gene[0]["Gene_Name"]}` });
  } else if (celltype === "Osteoblast") {
    genes = await Promoter_OB.find({ Gene: `${gene[0]["Gene_Name"]}` });
  } else if (celltype === "Osteocyte") {
    genes = await Promoter_OC.find({ Gene: `${gene[0]["Gene_Name"]}` });
  } else if (celltype === "Myoblast") {
    // ADD THIS
    genes = await Promoter_MB.find({ Gene: `${gene[0]["Gene_Name"]}` });
  } else if (celltype === "Myotube") {
    // ADD THIS
    genes = await Promoter_MT.find({ Gene: `${gene[0]["Gene_Name"]}` });
  }

  // skip promoter records without Hi-C bins, which would give NaN IGV ranges and chrNA BEDPE rows
  genes = genes?.filter(
    (g) => isPresent(g._doc.HiC_Promoter_bin) && isPresent(g._doc.HiC_Distal_bin)
  );

  const publicFolderPath = path.resolve(
    __dirname,
    "../../frontend/public/igv/temp"
  );
  const bedpeFilePath = path.join(
    publicFolderPath,
    `${gene[0]["Gene_Name"]}_${celltype}.bedpe.txt`
  );

  await generateBedpeFile(genes, bedpeFilePath);

  return genes;
};

// calculate the Igv locus range
const IgvRangeCalculator = async (celltype, gene) => {
  let start = Infinity;
  let end = -Infinity;
  // let genes = null
  let genes = await getPromoterData(celltype, gene);
  const resultObj = {};

  for (let gene of genes) {
    let HicBinStart = parseInt(gene._doc.HiC_Promoter_bin.split(":")[1]);
    let distalBinStart = parseInt(gene._doc.HiC_Distal_bin.split(":")[1]);
    let HicBinEnd = parseInt(gene._doc.HiC_Promoter_bin.split(":")[2]);
    let distalBinEnd = parseInt(gene._doc.HiC_Distal_bin.split(":")[2]);

    start = Math.min(start, HicBinStart, distalBinStart);
    end = Math.max(end, HicBinEnd, distalBinEnd);
  }

  resultObj["locusStart"] = start - 10000;
  resultObj["locusEnd"] = end + 10000;
  // console.log("resultObj", resultObj)

  return resultObj;
};

// generate bedpe file
const generateBedpeFile = async (genes, filePath) => {
  if (fs.existsSync(filePath)) {
    const existingFile = await fs.promises.readFile(filePath, "utf8");
    console.log(
      `BEDPE file already exists at ${filePath}, reading the file...`
    );
    return existingFile;
  } else {
    const bedpeDataArray = genes.flatMap((gene) => {
      const geneDoc = gene._doc;
      const HicBinArray = geneDoc.HiC_Promoter_bin.split(":");
      const distalBinArray = geneDoc.HiC_Distal_bin.split(":");
      const chr = `chr${HicBinArray[0]}`;

      return {
        chr1: chr,
        start1: distalBinArray[1],
        end1: distalBinArray[2],
        chr2: chr,
        start2: HicBinArray[1],
        end2: HicBinArray[2],
        long: 10,
      };
    });

    const bedpeString = bedpeDataArray
      .map(
        (item) =>
          `${item.chr1}\t${item.start1}\t${item.end1}\t${item.chr2}\t${item.start2}\t${item.end2}\t${item.long}`
      )
      .join("\n");

    // fs.writeFileSync(filePath, bedpeString, (err) => {
    //     if (err) throw err;
    // });
    await fs.promises.writeFile(filePath, bedpeString);
    console.log(`BEDPE file has been generated and saved to ${filePath}.`);
    return bedpeString;
  }
};

// generate proximal regulatory region
// const proximalRegion = async(gene, celltype) => {
//     let genes = await getPromoterData(celltype, gene);
//     let range = []
//     // console.log("genes in proximal helper function =====", genes)
//     for (let gene of genes) {
//         const rangeObj = {
//             chr: parseInt(gene._doc.Chr.replace('chr', '')),
//             start: gene._doc.Start,
//             end: gene._doc.End,
//         }
//         // Check if the range object already exists in the array
//         // temporary comment out  && gene._doc.OpenChromatin !== "NA"
//         if (!range.some(r => r.start === rangeObj.start && r.end === rangeObj.end)) {
//             console.log("chr", gene._doc.Chr)
//             range.push(rangeObj);  // Add range object to the array if it's unique
//         }
//     }
//     console.log("range in proximal helper function =====", range)

//     // Build an array of range conditions for the MongoDB query
//     let rangeConditions;
//     let result = [];
//     if (range.length > 0) {
//         rangeConditions = range.map(ele => ({
//             Chr: ele.chr,
//             Start: { $gte: ele.start, $lte: ele.end }
//         }));
//         console.log("condition", rangeConditions)

//         // Query the VariantModel where the Start falls within any of the ranges
//         result = await VariantModel.find({
//             $or: rangeConditions
//         });

//     }

//     return result;
// }

// TPM of each protein-coding gene in the five cell types (the RNA-seq used as CisLink input); built by
// phenotype_search/scripts/site_gene_expression.py and kept next to the IGV annotation files.
// The RNA-seq of the cell types comes from different pipelines and their TPM values are not on one scale (muscle
// cells are about 2.8 times lower overall), so each value is also given as a percentile within its cell type.
let expressionTable = null;
const loadExpression = async () => {
  if (!expressionTable) {
    const file = path.resolve(__dirname, "../../frontend/public/igv/annotation/gene_expression_tpm.json");
    const table = fs.existsSync(file) ? JSON.parse(await fs.promises.readFile(file, "utf8")) : {};
    if (table.genes) {
      table.sorted = table.cells.map((_, i) =>
        Object.values(table.genes).map((v) => v[i]).filter((x) => x !== null).sort((a, b) => a - b));
    }
    expressionTable = table;
  }
  return expressionTable;
};

// share of protein-coding genes of the cell type with a TPM at or below `x` (0-100)
const percentile = (sorted, x) => {
  if (x === null || sorted.length === 0) return null;
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= x) lo = mid + 1; else hi = mid;
  }
  return Math.round((100 * lo) / sorted.length);
};

router.get("/:id/expression", async (req, res) => {
  try {
    const table = await loadExpression();
    const tpm = table.genes?.[req.params.id];
    if (!tpm) {
      return res.status(404).json({ message: "No expression data found" });
    }
    return res.status(200).json({ cells: table.cells, tpm, percentile: tpm.map((x, i) => percentile(table.sorted[i], x)) });
  } catch (error) {
    return res.status(500).send("Sever error");
  }
});

router.get("/:id/proximal_regulatory", async (req, res) => {
  console.log("proximal regulatory =============");
  const id = req.params.id;
  const { celltype } = req.query;
  if (!CELLTYPES.includes(celltype)) {
    return res.status(400).send("Unknown celltype");
  }
  // const gene = await geneModel.find({Gene_Name: id});
  // const variants = await VariantModel.find({GeneName_ID_Ensembl: { $regex: id, $options: 'i' }});

  // let result = []
  // for (let variant of variants) {
  //     // console.log("variant", variant)
  //     if (celltype === "hMSC") {
  //         if (variant._doc.chromHMM_hMSC &&
  //             (variant._doc.chromHMM_hMSC.startsWith("1_") ||
  //              variant._doc.chromHMM_hMSC.startsWith("2_") ||
  //              variant._doc.chromHMM_hMSC.startsWith("3_") ||
  //              variant._doc.chromHMM_hMSC.startsWith("4_")
  //             )) {

  //                 result.push(variant);
  //         }
  //     } else if (celltype == "Osteoblast") {
  //         if (variant._doc.chromHMM_OB &&
  //             (variant._doc.chromHMM_OB.startsWith("1_") ||
  //              variant._doc.chromHMM_OB.startsWith("2_") ||
  //              variant._doc.chromHMM_OB.startsWith("3_") ||
  //              variant._doc.chromHMM_OB.startsWith("4_")
  //             )) {
  //                 // console.log("variant", variant)
  //                 result.push(variant);
  //         }
  //     }
  // }
  try {
    let cellTypeField;
    // if (celltype === "hMSC") {
    //     cellTypeField = "chromHMM_hMSC";
    // } else if (celltype === "Osteoblast") {
    //     cellTypeField = "chromHMM_OB";
    // }
    if (celltype === "hMSC") {
      cellTypeField = "chromHMM_hMSC";
    } else if (celltype === "Osteoblast") {
      cellTypeField = "chromHMM_OB";
    } else if (celltype === "Osteocyte") {
      cellTypeField = "chromHMM_OC";
    } else if (celltype === "Myoblast") {
      // ADD THIS
      cellTypeField = "chromHMM_MB";
    } else if (celltype === "Myotube") {
      // ADD THIS
      cellTypeField = "chromHMM_MT";
    }

    const variants = await VariantModel.find(
      {
        GeneName_ID_Ensembl: geneListRegex(id),
        [cellTypeField]: { $regex: ":[1-4]_" },
      },
      {
        _id: 1, // Include the _id field
        RSID: 1, // Include the RSID field
        variantID: 1, // Include the variantID field
        Region_Ensembl: 1, // Include the Region_Ensembl field
        GeneInfo_DistNG_Ensembl: 1, // Include the GeneInfo_DistNG_Ensembl field
        // Promoter_like_region: 1, // Include the Promoter_like_region field

        chromHMM_hMSC: 1, // Include the chromHMM_hMSC field
        chromHMM_OB: 1, // Include the chromHMM_OB field
        OpenChromatin_hMSC: 1, // Include the OpenChromatin_hMSC field
        OpenChromatin_OB: 1, // Include the OpenChromatin_OB field
        // add
        OpenChromatin_OC: 1,
        chromHMM_OC: 1,
        chromHMM_MB: 1,
        chromHMM_MT: 1,
        SigHiC_hMSC: 1, // Include the SigHiC_hMSC field
        SigHiC_OB: 1, // Include the SigHiC_OB field
        SigHiC_OC: 1, // Include the SigHiC_OC field
        OpenChromatin_MB: 1,
        OpenChromatin_MT: 1,
        SigHiC_MB: 1,
        SigHiC_MT: 1,
      }
    ).lean();
    // console.log("variants in proximal region", variants)
    if (variants.length > 0) {
      return res.status(200).json({ proximalRegion: variants });
    } else {
      return res
        .status(404)
        .json({ message: "No proximal regulatory data found" });
    }
  } catch (error) {
    return res.status(500).send("Sever error");
  }
});

const findDistalRegion = async (geneName, celltype) => {
  let cellTypeField;
  //   if (celltype === "hMSC") {
  //     cellTypeField = "chromHMM_hMSC";
  //   } else if (celltype === "Osteoblast") {
  //     cellTypeField = "chromHMM_OB";
  //   }
  if (celltype === "hMSC") {
    cellTypeField = "chromHMM_hMSC";
  } else if (celltype === "Osteoblast") {
    cellTypeField = "chromHMM_OB";
  } else if (celltype === "Osteocyte") {
    cellTypeField = "chromHMM_OC";
  } else if (celltype === "Myoblast") {
    // ADD
    cellTypeField = "chromHMM_MB";
  } else if (celltype === "Myotube") {
    // ADD
    cellTypeField = "chromHMM_MT";
  }

  const variants = await VariantModel.find(
    {
      GeneName_ID_Ensembl: geneListRegex(geneName),
      [cellTypeField]: { $regex: ":[1-4]_" },
    },
    {
      _id: 1, // Include the _id field
      RSID: 1, // Include the RSID field
      variantID: 1, // Include the variantID field
      Region_Ensembl: 1, // Include the Region_Ensembl field
      GeneInfo_DistNG_Ensembl: 1, // Include the GeneInfo_DistNG_Ensembl field
      //   Promoter_like_region: 1, // Include the Promoter_like_region field
      chromHMM_hMSC: 1, // Include the chromHMM_hMSC field
      chromHMM_OB: 1, // Include the chromHMM_OB field
      chromHMM_OC: 1, //add
      chromHMM_MB: 1, //add
      chromHMM_MT: 1, //add
      OpenChromatin_hMSC: 1, // Include the OpenChromatin_hMSC field
      OpenChromatin_OB: 1, // Include the OpenChromatin_OB field
      OpenChromatin_OC: 1, //add
      SigHiC_hMSC: 1, // Include the SigHiC_hMSC field
      SigHiC_OB: 1, // Include the SigHiC_OB field
      SigHiC_OC: 1, // Include the SigHiC_OC field
      OpenChromatin_MB: 1,
      OpenChromatin_MT: 1,
      SigHiC_MB: 1,
      SigHiC_MT: 1,
    }
  ).lean();

  return variants;
};

router.get("/:id/distal_regulatory", async (req, res) => {
  console.log("distal regulatory =============");
  const id = req.params.id;
  const { celltype } = req.query;
  if (!CELLTYPES.includes(celltype)) {
    return res.status(400).send("Unknown celltype");
  }
  // const variants = await VariantModel.find({GeneName_ID_Ensembl: { $regex: id, $options: 'i' }});
  // console.log("celltype in distal regulatory", celltype)

  // let result = []
  // for (let variant of variants) {
  //     // console.log("variant", variant)
  //     if (celltype === "hMSC") {
  //         if (variant._doc.chromHMM_hMSC &&
  //             (variant._doc.chromHMM_hMSC.startsWith("13_") ||
  //              variant._doc.chromHMM_hMSC.startsWith("14_") ||
  //              variant._doc.chromHMM_hMSC.startsWith("15_") ||
  //              variant._doc.chromHMM_hMSC.startsWith("16_") ||
  //              variant._doc.chromHMM_hMSC.startsWith("17_") ||
  //              variant._doc.chromHMM_hMSC.startsWith("18_")
  //             )) {

  //                 result.push(variant);
  //         }
  //     } else if (celltype == "Osteoblast") {
  //         if (variant._doc.chromHMM_OB &&
  //             (variant._doc.chromHMM_OB.startsWith("13_") ||
  //              variant._doc.chromHMM_OB.startsWith("14_") ||
  //              variant._doc.chromHMM_OB.startsWith("15_") ||
  //              variant._doc.chromHMM_OB.startsWith("16_") ||
  //              variant._doc.chromHMM_OB.startsWith("17_") ||
  //              variant._doc.chromHMM_OB.startsWith("18_")
  //             )) {
  //                 // console.log("variant", variant)
  //                 result.push(variant);
  //         }
  //     }
  // }

  // console.log("result", result[0])
  try {
    let cellTypeField;
    // if (celltype === "hMSC") {
    //   cellTypeField = "chromHMM_hMSC";
    // } else if (celltype === "Osteoblast") {
    //   cellTypeField = "chromHMM_OB";
    // }
    if (celltype === "hMSC") {
      cellTypeField = "chromHMM_hMSC";
    } else if (celltype === "Osteoblast") {
      cellTypeField = "chromHMM_OB";
    } else if (celltype === "Osteocyte") {
      cellTypeField = "chromHMM_OC";
    } else if (celltype === "Myoblast") {
      // ADD
      cellTypeField = "chromHMM_MB";
    } else if (celltype === "Myotube") {
      // ADD
      cellTypeField = "chromHMM_MT";
    }
    // console.log("celltype in distal fetch function", celltype)
    // console.log("gene name in distal fetch function", id)
    // console.log("celltypefield", cellTypeField)
    const variants = await VariantModel.find(
      {
        GeneName_ID_Ensembl: geneListRegex(id),
        [cellTypeField]: { $regex: ":1[3-8]_" },
      },
      {
        _id: 1, // Include the _id field
        RSID: 1, // Include the RSID field
        variantID: 1, // Include the variantID field
        Region_Ensembl: 1, // Include the Region_Ensembl field
        GeneInfo_DistNG_Ensembl: 1, // Include the GeneInfo_DistNG_Ensembl field
        // Promoter_like_region: 1, // Include the Promoter_like_region field
        chromHMM_OC: 1,
        chromHMM_MB: 1,
        chromHMM_MT: 1,
        chromHMM_hMSC: 1, // Include the chromHMM_hMSC field
        chromHMM_OB: 1, // Include the chromHMM_OB field
        OpenChromatin_hMSC: 1, // Include the OpenChromatin_hMSC field
        OpenChromatin_OB: 1, // Include the OpenChromatin_OB field
        OpenChromatin_OC: 1, // add
        SigHiC_hMSC: 1, // Include the SigHiC_hMSC field
        SigHiC_OB: 1, // Include the SigHiC_OB field
        SigHiC_OC: 1, // Include the SigHiC_OC field
        OpenChromatin_MB: 1,
        OpenChromatin_MT: 1,
        SigHiC_MB: 1,
        SigHiC_MT: 1,
      }
    );
    // console.log("variants in distal region", variants)
    if (variants.length > 0) {
      return res.status(200).json({ distalRegion: variants });
    } else {
      return res
        .status(404)
        .json({ message: "No distal regulatory data found" });
    }
  } catch (error) {
    return res.status(500).send("Sever error");
  }
});

router.get("/:id", async (req, res) => {
  const id = req.params.id;
  const { celltype } = req.query;
  if (!CELLTYPES.includes(celltype)) {
    return res.status(400).send("Unknown celltype");
  }

  // console.log("id in gene route", id)
  // console.log("celltype in gene route", celltype)

  try {
    const gene = await geneModel.find({ Gene_Name: id });
    const diseases = await Disease2variant.find({
      Reported_gene: geneListRegex(id),
    }).sort({ "P-value": 1 });
    const codingRegion = await VariantModel.find({
      GeneName_ID_Ensembl: id,
      Region_Ensembl: "exonic",
    });
    if (gene.length > 0) {
      let Igvrange = await IgvRangeCalculator(celltype, gene);
      return res.status(200).json({
        gene: gene,
        Igvrange: Igvrange,
        diseases: diseases,
        codingRegion: codingRegion,
      });
    } else {
      return res.status(404).send("Gene not found");
    }
  } catch (error) {
    return res.status(500).send("Sever error");
  }
});

export default router;
