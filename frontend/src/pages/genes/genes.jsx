import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import IgvGene from "../../components/IgvGene";
import GeneLoci from "./geneLoci";
import GeneElements from "./geneElements";
import { CELLS, canonicalCell } from "../phenotypes/phenotypeShared";
import "./genes.css";
import "../phenotypes/phenotypes.css";
// pagination
import Pagination from "../../components/Pagination/Pagination";

// Show "NA" for fields that are missing from the database document
const na = (value) => value ?? "NA";

const Genes = () => {
  const { Id } = useParams();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const celltype = canonicalCell(queryParams.get("celltype"));
  const navigate = useNavigate();
  const cellLabel = CELLS.find((c) => c.igv === celltype)?.label || celltype;
  const [genedata, setGenedata] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [expression, setExpression] = useState(null);
  const [Igvrange, setIgvrange] = useState(null);
  const [diseases, setDiseases] = useState(null);
  const [codingRegion, setCodingRegion] = useState(null);
  const [elements, setElements] = useState(null);
  const [activeTab, setActiveTab] = useState(1);

  // pagination for coding region
  const [currentItems, setCurrentItems] = useState([]);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // pagination for GWAS Results
  const [currentDiseaseItems, setCurrentDiseaseItems] = useState([]);
  const [diseaseItemsPerPage, setDiseaseItemsPerPage] = useState(10);

  useEffect(() => {
    async function fetchData() {
      setNotFound(false);
      const url = new URL(`${import.meta.env.VITE_EXPRESS_URL}/genes/${Id}`);
      url.search = new URLSearchParams({ celltype: celltype }).toString();

      console.log("Full URL:", url.toString());

      const res = await fetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      if (res.ok) {
        const result = await res.json();
        console.log("result in genes.jsx", result);
        setGenedata(result.gene[0]);
        setIgvrange(result.Igvrange);
        setDiseases(result.diseases);
        setCodingRegion(result.codingRegion);
      } else {
        console.log(res.status);
        setGenedata(null);
        setNotFound(true);
      }
    }
    fetchData();
    // the element table depends on the cell type
    setElements(null);
    fetch(`${import.meta.env.VITE_EXPRESS_URL}/genes/${Id}/elements?celltype=${celltype}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setElements(d || { counts: { promoter: 0, proximal: 0, distal: 0, high: 0 }, elements: [] }))
      .catch(() => setElements({ counts: { promoter: 0, proximal: 0, distal: 0, high: 0 }, elements: [] }));
    fetch(`${import.meta.env.VITE_EXPRESS_URL}/genes/${Id}/expression`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setExpression)
      .catch(() => setExpression(null));
  }, [Id, celltype]);

  useEffect(() => {
    document.title = `${Id} | MSK 3D Epigenome Atlas`;
  }, [Id]);

  // useEffect for coding region pagination
  useEffect(() => {
    if (codingRegion) {
      setCurrentItems(codingRegion.slice(0, itemsPerPage));
    }
  }, [codingRegion, itemsPerPage]);

  // useEffect for GWAS Results pagination
  useEffect(() => {
    if (diseases) {
      setCurrentDiseaseItems(diseases.slice(0, diseaseItemsPerPage));
    }
  }, [diseases, diseaseItemsPerPage]);

  const downloadCSV = (type) => {
    // if (!diseases) return;
    // Function to wrap a value in double quotes if it contains commas or newlines
    const escapeCSVValue = (value) => {
      if (value === undefined || value === null) return "NA";
      if (
        typeof value === "string" &&
        (value.includes(",") || value.includes("\n"))
      ) {
        return `"${value}"`; // Enclose the value in double quotes
      }
      return value;
    };
    let headers;
    let rows;
    if (type === "GWAS" && diseases) {
      // Define CSV column headers
      headers = [
        "Reported Gene",
        "Phenotype",
        "Variant",
        "P-value",
        "OR-Beta",
        "Pubmed",
        "Study Accession",
      ];
      // Map through the diseases data to create rows
      rows = diseases.map((disease) => [
        escapeCSVValue(disease["Reported_gene"]), // Escape commas in reported genes
        escapeCSVValue(disease["Disease_trait"]),
        escapeCSVValue(disease["RSID"]),
        escapeCSVValue(disease["P-value"]),
        escapeCSVValue(disease["OR-Beta"]),
        escapeCSVValue(disease["Pubmed"]),
        escapeCSVValue(disease["STUDY_ACCESSION"]),
      ]);
    } else if (type === "codingRegion" && codingRegion) {
      // Define CSV column headers
      headers = ["RSID", "VariantID", "ExonicFunc_Ensembl", "AAChange_Ensembl"];
      // Map through the diseases data to create rows
      rows = codingRegion.map((region) => [
        escapeCSVValue(region.rsid), // Escape commas in reported genes
        escapeCSVValue(region["variantID"]),
        escapeCSVValue(region.func),
        escapeCSVValue(region.aa?.join(",")),
      ]);
    }

    if (headers && rows) {
      // Create CSV content
      const csvContent = [headers, ...rows]
        .map((row) => row.join(","))
        .join("\n");

      // Create a blob and download it
      const blob = new Blob([csvContent], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${Id}_${type}_results.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      console.error("No data available for download");
    }
  };

  // coding region pagination
  const handlePageChange = (offset) => {
    setCurrentItems(codingRegion.slice(offset, offset + itemsPerPage));
  };

  // GWAS Results pagination
  const handleDiseasePageChange = (offset) => {
    setCurrentDiseaseItems(
      diseases.slice(offset, offset + diseaseItemsPerPage)
    );
  };

  // coding region pagination
  const handleItemsPerPageChange = (e) => {
    setItemsPerPage(parseInt(e.target.value));
    handlePageChange(0); // Reset to first page
  };

  // GWAS Results pagination
  const handleDiseaseItemsPerPageChange = (e) => {
    setDiseaseItemsPerPage(parseInt(e.target.value));
    handleDiseasePageChange(0); // Reset to first page
  };

  if (notFound) {
    return (
      <div>
        <h1 className="gene-h1">{Id}</h1>
        <p>
          No gene named <strong>{Id}</strong> was found. The atlas covers protein-coding genes (GENCODE v29); non-coding
          genes are not included. Check the symbol, or go back to the <Link to="/">search page</Link>.
        </p>
      </div>
    );
  }
  if (!genedata) {
    return <div>Loading gene data...</div>;
  }

  return (
    <div>
      <div>
        <h1 className="gene-h1">{genedata["Gene_Name"]}</h1>
        {/* the atlas uses GENCODE v29 gene names; a gene renamed since, or missing from the gene table, says so */}
        {genedata.current_name ? <p className="gene-note">Current name: {genedata.current_name} (the atlas uses the GENCODE v29 name).</p>
          : genedata.source ? <p className="gene-note">Gene record from GENCODE v29 (the gene set the atlas uses).</p> : null}
        <div className="phenotype-toolbar">
          <label>
            Cell type{" "}
            <select value={celltype} onChange={(e) => navigate(`/genes/${Id}?celltype=${e.target.value}`)}>
              {CELLS.map((c) => (
                <option key={c.igv} value={c.igv}>{c.label}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="gene_card">
          <h2>{genedata["Gene_Name"]}</h2>
          <div className="gene_info">
            <div className="gene_info_row">
              <strong className="gene_info_title">Ensembl ID:</strong>
              <span>
                <a
                  className="gene_external_link"
                  href={`http://www.ensembl.org/Homo_sapiens/Gene/Summary?g=${genedata.ID}`}
                  target="_blank"
                >
                  {genedata.ID}
                </a>
              </span>
            </div>
            <div className="gene_info_row">
              <strong className="gene_info_title">Gene Type:</strong>
              <span>{genedata["Gene_Type"]}</span>
            </div>
            <div className="gene_info_row">
              <strong className="gene_info_title">Region(GRCh38/hg38):</strong>
              <span>{`Chr${genedata.Chr}:${genedata.Start}-${genedata.End}`}</span>
            </div>
            <div className="gene_info_row">
              <strong className="gene_info_title">Orientation:</strong>
              <span>
                {genedata.Strand === "+" ? `Plus strand` : `Minus strand`}
              </span>
            </div>
            <div className="gene_info_row">
              <strong className="gene_info_title">Size:</strong>
              <span>{Number(genedata.Len).toLocaleString("en-US")} bp</span>
            </div>
            <div className="gene_info_row">
              <strong className="gene_info_title">GeneCards:</strong>
              <a
                className="gene_external_link"
                href={`https://www.genecards.org/cgi-bin/carddisp.pl?gene=${genedata["Gene_Name"]}`}
                target="_blank"
              >
                {genedata["Gene_Name"]}
              </a>
            </div>
            {expression && (
              <div className="gene_info_row">
                <strong className="gene_info_title" title="Percentile among the protein-coding genes of each cell type; TPM in brackets. TPM values are not comparable between cell types, because the RNA-seq data come from different sources.">
                  Expression (percentile in the cell type):
                </strong>
                <span className="gene_expression">
                  {expression.cells.map((c, i) => (
                    <span key={c} className={c === celltype ? "gene_expression_cell current" : "gene_expression_cell"}>
                      {CELLS.find((x) => x.igv === c)?.label || c}{" "}
                      <strong>{expression.percentile?.[i] === null || expression.percentile?.[i] === undefined ? "NA" : expression.percentile[i]}</strong>
                      {expression.tpm[i] === null ? "" : <span className="gene_expression_tpm"> ({expression.tpm[i].toFixed(1)} TPM)</span>}
                    </span>
                  ))}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <GeneLoci gene={genedata["Gene_Name"]} celltype={celltype} />

      {genedata && celltype && Igvrange && elements ? (
        <div className="gene-igv">
          <div>
            <IgvGene gene={genedata} celltype={celltype} cellLabel={cellLabel} Igvrange={Igvrange} elements={elements.elements} loops={elements.loops} />
          </div>
        </div>
      ) : null}

      <div className="gene-page-tabs">
        <button
          className={activeTab === 1 ? "active-tab" : "tab"}
          onClick={() => setActiveTab(1)}
        >
          Coding Region
        </button>
        <button
          className={activeTab === 2 ? "active-tab" : "tab"}
          onClick={() => setActiveTab(2)}
        >
          Cis-regulatory elements
        </button>
      </div>

      {activeTab === 1 && (
        <div>
          <button
            onClick={() => downloadCSV("codingRegion")}
            className="csv-download-button"
          >
            <i className="fa-solid fa-download"></i>
            Download Coding Region CSV
          </button>
          <div className="table-wrapper">
            <h3>{`Coding variants of ${Id}`}</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>RSID</th>
                  <th>VariantID</th>
                  <th>Consequence</th>
                  <th>Amino acid change</th>
                </tr>
              </thead>
              {codingRegion && codingRegion.length === 0 && (
                <tbody>
                  <tr>
                    <td colSpan="4">No coding variants of {Id} are in the variant database.</td>
                  </tr>
                </tbody>
              )}
              {currentItems?.map((region, index) => {
                return (
                  <tbody key={index} className="disease-row-tbody">
                    <tr>
                      <td>
                        <a
                          href={`https://www.ncbi.nlm.nih.gov/snp/${region.rsid}/`}
                          target="_blank"
                          className="gene_external_link"
                        >
                          {region.rsid}
                        </a>
                      </td>
                      <td>{na(region.variantID)}</td>
                      <td>{na(region.func)}</td>
                      <td>{na(region.aa?.join(", "))}</td>
                    </tr>
                  </tbody>
                );
              })}
            </table>
          </div>

          <div className="pagination-container">
            {codingRegion && (
              <Pagination
                key={itemsPerPage}
                itemsPerPage={itemsPerPage}
                items={codingRegion}
                onPageChange={handlePageChange}
              />
            )}
            {codingRegion && (
              <div className="items-per-page-options-container">
                <select onChange={handleItemsPerPageChange}>
                  <option value="10">10</option>
                  <option value="20">20</option>
                  <option value="30">30</option>
                </select>
                <span>
                  {" "}
                  Showing{" "}
                  {currentItems.length > 0
                    ? `${codingRegion.indexOf(currentItems[0]) + 1} to ${
                        codingRegion.indexOf(
                          currentItems[currentItems.length - 1]
                        ) + 1
                      }`
                    : "0"}{" "}
                  of {codingRegion.length} Results
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 2 && (
        <GeneElements gene={genedata["Gene_Name"]} celltype={celltype} cellLabel={cellLabel} data={elements} />
      )}

      <>
        <div className="gene-disease-table-container">
          <button
            onClick={() => downloadCSV("GWAS")}
            className="csv-download-button"
          >
            <i className="fa-solid fa-download"></i>
            Download GWAS Catalog CSV
          </button>
          <div className="table-wrapper">
            <h3>{`GWAS Catalog associations reporting ${Id}`}</h3>
            <p className="phenotype-note gene-table-note">
              Genes reported by the authors of each study in the GWAS Catalog; not a result of the atlas.
            </p>
            <table className="table">
              <thead>
                <tr>
                  <th>Reported Gene</th>
                  <th>Phenotype</th>
                  <th>RSID</th>
                  <th>P-value</th>
                  <th>OR-Beta</th>
                  <th>Pubmed</th>
                  <th>Study Accession</th>
                </tr>
              </thead>

              {currentDiseaseItems?.map((disease) => {
                return (
                  <tbody key={disease._id} className="disease-row-tbody">
                    <tr>
                      <td>{na(disease["Reported_gene"])}</td>
                      <td>{na(disease["Disease_trait"])}</td>
                      <td>
                        <a
                          className="gene_external_link"
                          href={`https://www.ncbi.nlm.nih.gov/snp/${disease["RSID"]}`}
                        >
                          {disease["RSID"]}
                        </a>
                      </td>
                      <td>{na(disease["P-value"])}</td>
                      <td>{na(disease["OR-Beta"])}</td>
                      <td>
                        <a
                          className="gene_external_link"
                          href={`http://pubmed.ncbi.nlm.nih.gov/${disease["Pubmed"]}/`}
                          target="_blank"
                        >
                          {disease["Pubmed"]}
                        </a>
                      </td>
                      <td>
                        <a
                          className="gene_external_link"
                          href={`http://www.ebi.ac.uk/gwas/studies/${disease["STUDY_ACCESSION"]}`}
                          target="_blank"
                        >
                          {disease["STUDY_ACCESSION"]}
                        </a>
                      </td>
                    </tr>
                  </tbody>
                );
              })}
            </table>
          </div>
        </div>

        <div className="pagination-container">
          {diseases && (
            <Pagination
              key={diseaseItemsPerPage}
              itemsPerPage={diseaseItemsPerPage}
              items={diseases}
              onPageChange={handleDiseasePageChange}
            />
          )}
          {diseases && (
            <div className="items-per-page-options-container">
              <select onChange={handleDiseaseItemsPerPageChange}>
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="30">30</option>
              </select>
              <span>
                {" "}
                Showing{" "}
                {currentDiseaseItems.length > 0
                  ? `${diseases.indexOf(currentDiseaseItems[0]) + 1} to ${
                      diseases.indexOf(
                        currentDiseaseItems[currentDiseaseItems.length - 1]
                      ) + 1
                    }`
                  : "0"}{" "}
                of {diseases.length} Results
              </span>
            </div>
          )}
        </div>
      </>
    </div>
  );
};

export default Genes;
