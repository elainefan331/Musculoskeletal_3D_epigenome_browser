import { useEffect, useState } from "react";
import { useParams, useLocation, useNavigate, Link } from "react-router-dom";
import IgvVariant from "../../components/IgvVariant";
import { CELLS } from "../phenotypes/phenotypeShared";
import "./variants.css";
import "../phenotypes/phenotypes.css";

// Show "NA" for fields that are missing from the database document
const na = (value) => value ?? "NA";

// suffix of the per-cell annotation fields of a variant document
const FIELD = { hMSC: "hMSC", Osteoblast: "OB", Osteocyte: "OC", Myoblast: "MB", Myotube: "MT" };
const CLASS_LABEL = { promoter: "Promoter", proximal: "Proximal", distal: "Distal" };

const fmtInt = (x) => Number(x).toLocaleString("en-US");
const fmtDistance = (d) => (d >= 1000 ? `${(d / 1000).toFixed(d >= 100000 ? 0 : 1)} kb` : `${d} bp`);
const fmtQ = (q) => (q < 0.001 ? q.toExponential(1) : q.toFixed(3));

// how a gene row is supported
const evidence = (g) =>
  g.tier === "element" ? "Candidate element" : g.tier === "bin"
    ? (g.same_gene_promoter ? "Hi-C contact between two promoters of the gene, not in a candidate element" : "Hi-C contact, not in a candidate element")
    : "CisLink only";

const Variants = () => {
  const { Id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [showallele, setShowallele] = useState(null);
  const queryParams = new URLSearchParams(location.search);
  const celltype = queryParams.get("celltype");
  const cellLabel = CELLS.find((c) => c.igv === celltype)?.label || celltype;

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setNotFound(false);
    setShowallele(null);
    const url = new URL(`${import.meta.env.VITE_EXPRESS_URL}/variants/${Id}`);
    url.search = new URLSearchParams({ celltype: celltype }).toString();
    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((result) => {
        if (cancelled) return;
        if (!result) {
          setNotFound(true);
          return;
        }
        setData(result);
        setShowallele(result.variant[0]);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      });
    return () => {
      cancelled = true;
    };
  }, [Id, celltype]);

  const variantdata = data?.variant;
  const genes = data?.genes || [];
  const tier = genes.some((g) => g.tier === "element") ? "element" : genes.some((g) => g.tier === "bin") ? "bin" : null;
  const hasCislink = genes.some((g) => g.cislink);

  const downloadCSV = () => {
    const headers = ["gene", "evidence", "class", "distance_variant_to_nearest_tss", "contact_tss", "distance_variant_to_contact_tss",
      "hic_contacts", "observed_over_expected", "q_value",
      "on_loop", "confidence", "cislink_base_score", "cislink_locus"];
    const lines = genes.map((g) => [
      g.gene, `"${evidence(g)}"`, g.class ?? (g.tier === "bin" ? "distal" : ""), g.variant_distance,
      g.class === "distal" || g.tier === "bin" ? g.tss_contact ?? "" : "", g.class === "distal" || g.tier === "bin" ? g.variant_distance_contact ?? "" : "",
      g.hic_count ?? "", g.hic_ratio ?? "",
      g.q ?? "", g.loop === undefined ? "" : g.loop ? "yes" : "no", g.confidence ?? "", g.cislink?.score ?? "", g.cislink?.locus_id ?? "",
    ].join(","));
    const url = URL.createObjectURL(new Blob([[headers.join(","), ...lines].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${Id}_${celltype}_linked_genes.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="variant-page-container">
      <h1 className="variant-h1">Variant search results - GRCh38</h1>
      <div className="phenotype-toolbar">
        <label>
          Cell type{" "}
          <select value={celltype || ""} onChange={(e) => navigate(`/variants/${Id}?celltype=${e.target.value}`)}>
            {CELLS.map((c) => (
              <option key={c.igv} value={c.igv}>{c.label}</option>
            ))}
          </select>
        </label>
      </div>
      {notFound && (
        <h1 className="no-results-message">{`No results found for ${Id}`}</h1>
      )}
      {!variantdata ? null : (
        <div className="table-wrapper">
          <h3>
            {Id} in {cellLabel}
          </h3>
          <table className="table">
            <thead>
              <tr>
                {variantdata.length > 1 && (
                  <th>Select to show Allele Frequency</th>
                )}
                <th className="narrow-column">RSID</th>
                <th>VariantID</th>
                <th className="narrow-column">Region</th>
                <th className="narrow-column">Gene</th>
                <th>Distance with gene</th>
                <th className="narrow-column">Chromatin state</th>
                <th>Open Chromatin</th>
              </tr>
            </thead>
            {variantdata.map((variant) => {
              return (
                <tbody key={variant._id}>
                  <tr>
                    {variantdata.length > 1 && (
                      <td>
                        <input
                          type="radio"
                          name="selectVariant"
                          checked={showallele === variant}
                          onChange={() => setShowallele(variant)}
                        />
                      </td>
                    )}
                    <td className="narrow-column">
                      <a
                        href={`http://www.ncbi.nlm.nih.gov/snp/${variant.RSID}/`}
                        target="_blank"
                        className="variant-external-links"
                      >
                        {variant.RSID}
                      </a>
                    </td>
                    <td>
                      {`Chr${variant.Chr}:${variant.Start}:${variant.Ref}:`}
                      <span style={{ color: "red" }}>{variant.Alt}</span>
                    </td>
                    <td className="narrow-column">{na(variant.Region_Ensembl)}</td>
                    <td className="narrow-column">
                      {variant.GeneName_ID_Ensembl}
                    </td>
                    <td>{na(variant.GeneInfo_DistNG_Ensembl)}</td>
                    <td className="narrow-column">{na(variant[`chromHMM_${FIELD[celltype]}`])}</td>
                    <td>{na(variant[`OpenChromatin_${FIELD[celltype]}`])}</td>
                  </tr>
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      {data && (
        <div className="variant-links">
          <h3 className="variant-section-title">Genes linked to {Id} in {cellLabel}</h3>
          <ul className="variant-summary">
            <li>
              <strong>Fine-mapping:</strong>{" "}
              {data.credibleSets.length === 0 ? "not in a credible set of the atlas phenotypes." : data.credibleSets.map((c, i) => (
                <span key={`${c.locus_id}-${c.cs_id}-${c.variant_hg38}`}>
                  {i > 0 ? "; " : ""}
                  <Link className="phenotype-link" to={`/loci/${c.locus_id}?celltype=${celltype}`}>{c.locus_id}</Link>{" "}
                  <span className="variant-muted">({c.phenotype_id}, credible set {c.cs_id}, PIP {c.pip.toFixed(2)})</span>
                </span>
              ))}
            </li>
            <li>
              <strong>Candidate element:</strong>{" "}
              {data.element
                ? `${data.chr}:${fmtInt(data.element.el_start + 1)}-${fmtInt(data.element.el_end)} (open chromatin in ${cellLabel}, assigned to the genes below)`
                : tier === "bin"
                ? `none assigned to a gene; the genes below are the promoters in contact with the variant's 5-kb bin`
                : `none assigned to a gene, and no significant promoter contact of the variant's 5-kb bin`}
            </li>
            <li>
              <strong>Chromatin loop:</strong>{" "}
              {data.loops.length === 0 ? "the variant is not in a loop anchor." : `the variant is in an anchor of ${data.loops.length} loop${data.loops.length > 1 ? "s" : ""}.`}
            </li>
          </ul>
          {genes.length === 0 ? (
            <p className="phenotype-note">No gene is linked to {Id} in {cellLabel}.</p>
          ) : (
            <>
              <p className="phenotype-note">
                One row per gene. <strong>Candidate element</strong>: the variant lies in an open-chromatin region of {cellLabel};
                the values are those of the element and the gene. A gene has a promoter at the transcription start site (TSS)
                of every transcript, as in CisLink (promoter: within 1 kb of a TSS of the gene (any transcript);
                proximal: 1-10 kb from the nearest TSS, listed without a test; distal: a Hi-C interaction with a promoter of the
                gene that is significant for the distance, q &lt; 0.05; <em>high confidence</em> when q &lt; 0.01 and on a chromatin loop).{" "}
                <strong>Hi-C contact, not in a candidate element</strong>: the variant is outside the candidate elements, and its
                5-kb bin has a significant contact with a promoter of the gene. All variants of an element or of a bin share these
                values. <strong>Contact TSS</strong>: the TSS whose promoter is in contact, when it is not the nearest one.
                {hasCislink && <> <strong>CisLink-Base</strong>: score of the gene where this variant is the driving variant of its credible set.</>}
              </p>
              <button onClick={downloadCSV} className="csv-download-button">
                <i className="fa-solid fa-download"></i>
                Download linked genes CSV
              </button>
              <div className="phenotype-table-wrapper">
                <table className="phenotype-table">
                  <thead>
                    <tr>
                      <th>Gene</th>
                      <th>Evidence</th>
                      <th>Class</th>
                      <th title="Distance from the variant to the nearest TSS of the gene (any transcript)">Variant to nearest TSS</th>
                      <th title="Rows with a Hi-C interaction: distance from the variant to the TSS whose promoter is in contact">Variant to contact TSS</th>
                      <th title="Hi-C contacts between the promoter bin and the bin of the element or of the variant">Hi-C contacts</th>
                      <th title="Contacts relative to the expectation for the distance">Observed / expected</th>
                      <th>q value</th>
                      <th title="The pair lies on a chromatin loop (HiCCUPS)">Loop</th>
                      <th>Confidence</th>
                      {hasCislink && <th title="CisLink-Base score of the gene where this variant is the driving variant of its credible set">CisLink-Base</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {genes.map((g) => {
                      const cls = g.class || (g.tier === "bin" ? "distal" : null);
                      const tested = cls === "distal" && g.q !== undefined;
                      return (
                        <tr key={g.gene} className={`variant-gene-${g.tier}`}>
                          <td><Link className="phenotype-link" to={`/genes/${g.gene}?celltype=${celltype}`}>{g.gene}</Link></td>
                          <td>{evidence(g)}</td>
                          <td>{cls ? CLASS_LABEL[cls] : ""}</td>
                          <td>{fmtDistance(g.variant_distance)}</td>
                          <td>
                            {!(cls === "distal" && g.variant_distance_contact !== undefined) ? "" : g.tss_contact === g.tss
                              ? <span className="variant-muted">nearest TSS</span>
                              : <span title={`TSS at ${data.chr}:${fmtInt(g.tss_contact)}`}>{fmtDistance(g.variant_distance_contact)}</span>}
                          </td>
                          <td>{g.hic_count === undefined ? "" : fmtInt(g.hic_count)}</td>
                          <td>{g.hic_ratio === undefined ? "" : g.hic_ratio.toFixed(2)}</td>
                          <td>{tested ? fmtQ(g.q) : cls === "proximal" ? <span className="variant-muted">not tested</span> : ""}</td>
                          <td>{tested ? (g.loop ? "yes" : "—") : ""}</td>
                          <td>{g.confidence === "high" ? <span className="variant-high">High confidence</span> : g.confidence === "standard" ? "Standard" : ""}</td>
                          {hasCislink && (
                            <td>
                              {g.cislink ? (
                                <Link className="phenotype-link" to={`/loci/${g.cislink.locus_id}?celltype=${celltype}`}
                                  title={`${g.cislink.phenotype_id}: rank ${g.cislink.rank} among the candidate genes of the credible set`}>
                                  {g.cislink.score.toFixed(2)}
                                </Link>
                              ) : ""}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {showallele && (
        <div className="table-wrapper">
          <h3>{`Allele Frequency (variantID: ${showallele.variantID})`}</h3>
          <table className="table">
            <thead>
              <tr>
                <th> </th>
                <th>1000 Genomes</th>
                <th>gnomAD</th>
              </tr>
            </thead>
            <tbody>
              {[["ALL", "ALL", "All"], ["AFR", "AFR", "AFR"], ["AMR", "AMR", "AMR"], ["EAS", "EAS", "EAS"], ["EUR", "EUR", "NFE"], ["SAS", "SAS", "SAS"]].map(([label, kg, gnomad]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{na(showallele[`1000g_${kg}`])}</td>
                  <td>{na(showallele[`gnomAD_${gnomad}`])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && showallele && (
        <IgvVariant variant={showallele} celltype={celltype} cellLabel={cellLabel} data={data} />
      )}
    </div>
  );
};

export default Variants;
