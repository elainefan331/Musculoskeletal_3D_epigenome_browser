import { useEffect, useState } from "react";
import { useParams, useLocation, useNavigate, Link } from "react-router-dom";
import IgvVariant from "../../components/IgvVariant";
import { statesInfo } from "../../components/igvTracks";
import VariantCislink from "./VariantCislink.jsx";
import { CELLS, BASE_MARKS_TEXT, setNumber } from "../phenotypes/phenotypeShared";
import SetChips from "../phenotypes/SetChips.jsx";
import BaseScore from "../phenotypes/BaseScore.jsx";
import "./variants.css";
import "../phenotypes/phenotypes.css";
import MarksDiamond from "../phenotypes/MarksDiamond.jsx";

// Show "NA" for fields that are missing from the database document
const na = (value) => value ?? "NA";

// key of the per-cell annotation fields of a variant (`state`, `element`)
const FIELD = { hMSC: "hMSC", Osteoblast: "OB", Osteocyte: "OC", Myoblast: "MB", Myotube: "MT" };
const CLASS_LABEL = { promoter: "Promoter", proximal: "Proximal", distal: "Distal", predicted: "CisLink-predicted link" };
// a Tier 2 credible-set variant that enters no gene ranking (PIP at most 0.1 in a set with a variant above 0.1) is not
// scored [wording to be confirmed by the A35 analysis record]
const UNSCORED_BELOW_PIP_TEXT = "This variant has a PIP of 0.1 or less in a credible set that has variants above 0.1, so it does not enter the "
  + "set's gene ranking. Only the variants that enter a ranking are scored with CisLink; see the set's ranked genes on its locus page.";
const fmtPercentile = (p) => (p >= 99.95 ? ">99.9" : p.toFixed(1));

const fmtInt = (x) => Number(x).toLocaleString("en-US");
const fmtDistance = (d) => (d >= 1000 ? `${(d / 1000).toFixed(d >= 100000 ? 0 : 1)} kb` : `${d} bp`);
const fmtQ = (q) => (q < 0.001 ? q.toExponential(1) : q.toFixed(3));

// how a gene row is supported; `unlinked`: the variant lies in a candidate element that has no pair with a gene
const evidence = (g, unlinked) => {
  if (g.tier === "element") return g.class === "predicted" ? "Candidate element, CisLink-predicted link (no significant Hi-C interaction)" : "Candidate element";
  if (g.tier !== "bin") return "CisLink only";
  if (g.same_gene_promoter) {
    return unlinked ? "Hi-C contact between two promoters of the gene (the variant's 5-kb bin)"
      : "Hi-C contact between two promoters of the gene, not in a candidate element";
  }
  return unlinked ? "Hi-C contact of the variant's 5-kb bin" : "Hi-C contact, not in a candidate element";
};

// genes of the variant from the gene annotation, and its distance to them
const annotatedGenes = (v) =>
  v.genes ? v.genes.join(", ")
    : v.nearest ? [v.nearest.left?.gene, v.nearest.right?.gene].filter(Boolean).join(", ")
    : "NA";
const annotatedDistance = (v) => {
  if (v.dist) return v.dist.map((d) => (d === null ? "NA" : fmtDistance(d))).join(", ");
  if (v.nearest) return [v.nearest.left, v.nearest.right].filter(Boolean).map((n) => `${n.gene} ${n.dist === null || n.dist === undefined ? "NA" : fmtDistance(n.dist)}`).join(", ");
  return v.region && v.region !== "intergenic" ? "within the gene" : "NA";
};
const fmtFreq = (x) => (x === undefined || x === null ? "NA" : x === 0 ? "0" : x < 0.001 ? x.toExponential(2) : x.toFixed(4));

// The alleles found, by position: an rsID can have several alternate alleles at one position, and a few alleles sit
// at the same position of X and Y (pseudoautosomal regions). The position-level annotation (region, genes, chromatin
// state, element) is shown once per position; what differs between alleles is in the allele table.
const byPosition = (variants) => {
  const groups = [];
  for (const v of variants) {
    const key = `${v.chr}:${v.pos}`;
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, chr: v.chr, pos: v.pos, alleles: [] }));
    g.alleles.push(v);
  }
  return groups;
};
const allFreq = (v) => v.gnomad?.all ?? v.kg?.all;
const hasFreq = (v) => v.kg?.all !== undefined || v.gnomad?.all !== undefined;
const uniq = (xs) => [...new Set(xs)];
// what the allele changes: protein changes for coding alleles, else the cDNA change; `full` lists every transcript
const consequence = (v) => {
  const aa = Array.isArray(v.aa) ? v.aa : [];
  if (aa.length) {
    const p = uniq(aa.map((x) => x.split(":").pop()).filter((x) => x.startsWith("p.")));
    return { text: [v.func, ...p].filter(Boolean).join(", "), full: aa.join("\n") };
  }
  if (v.detail) {
    const parts = String(v.detail).split(",");
    return { text: uniq(parts.map((x) => x.split(":").pop())).join(", "), full: parts.join("\n") };
  }
  return { text: v.func || "", full: "" };
};
const shortAllele = (x) => (x.length > 12 ? `${x.slice(0, 10)}…` : x);
const POPULATIONS = [["All", "all", "all"], ["AFR", "afr", "afr"], ["AMR", "amr", "amr"], ["EAS", "eas", "eas"], ["EUR (gnomAD: NFE)", "eur", "nfe"], ["SAS", "sas", "sas"]];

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
        const fine = new Set((result.credibleSets || []).map((c) => c.variant_hg38));
        setShowallele(result.variant.find((v) => fine.has(v.variantID))
          || [...result.variant].sort((a, b) => (allFreq(b) ?? -1) - (allFreq(a) ?? -1))[0]);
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
  const hasExtended = genes.some((g) => g.extended_percentile !== undefined);
  // the variant lies in a candidate element that has no measured pair with a gene (none at all, or only predictions)
  const unlinked = data?.element?.linked === false || data?.element?.measured === false;

  const downloadCSV = () => {
    const headers = ["gene", "evidence", "class", "distance_variant_to_nearest_tss", "contact_tss", "distance_variant_to_contact_tss",
      "hic_contacts", "observed_over_expected", "q_value",
      "on_loop", "confidence", "element_cislink_extended_percentile_in_cell", "element_cislink_extended_rank_in_gene",
      "elements_scored_for_gene", "cislink_base_score", "cislink_locus"];
    const lines = genes.map((g) => [
      g.gene, `"${evidence(g, unlinked)}"`, g.class ?? (g.tier === "bin" ? "distal" : ""), g.variant_distance,
      g.class === "distal" || g.tier === "bin" ? g.tss_contact ?? "" : "", g.class === "distal" || g.tier === "bin" ? g.variant_distance_contact ?? "" : "",
      g.hic_count ?? "", g.hic_ratio ?? "",
      g.q ?? "", g.loop === undefined ? "" : g.loop ? "yes" : "no", g.confidence ?? "",
      g.extended_percentile ?? "", g.extended_rank_in_gene ?? "", g.n_elements_of_gene ?? "", g.cislink?.score ?? "", g.cislink?.locus_id ?? "",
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
          {byPosition(variantdata).map((g) => {
            const v0 = g.alleles[0];
            const rsids = uniq(g.alleles.flatMap((v) => v.rsids || [v.rsid]).filter(Boolean));
            const fineBy = {};
            for (const c of data.credibleSets) (fineBy[c.variant_hg38] ??= []).push(c);
            const alleles = [...g.alleles].sort((a, b) =>
              (fineBy[b.variantID] ? 1 : 0) - (fineBy[a.variantID] ? 1 : 0) || (allFreq(b) ?? -1) - (allFreq(a) ?? -1));
            const withFreq = alleles.filter(hasFreq);
            const el = v0.element?.[FIELD[celltype]];
            return (
              <div key={g.key} className="variant-position">
                <ul className="variant-position-summary">
                  <li>
                    {rsids.map((rsid, i) => (
                      <span key={rsid}>
                        {i > 0 ? ", " : ""}
                        <a href={`https://www.ncbi.nlm.nih.gov/snp/${rsid}/`} target="_blank" rel="noreferrer" className="variant-external-links">{rsid}</a>
                      </span>
                    ))}
                    {rsids.length > 0 ? " · " : ""}chr{g.chr}:{fmtInt(g.pos)} (GRCh38)
                  </li>
                  {v0.annotated === false ? (
                    <li>Not in the variant annotation (dbSNP 157): position and alleles from the fine-mapping; region, chromatin
                      state, element and frequencies are not available.</li>
                  ) : null}
                  <li><strong>Region:</strong> {na(v0.region)}{v0.genes || v0.nearest ? <> · <strong>Gene:</strong> {annotatedGenes(v0)}</> : null}
                    {v0.region === "intergenic" || v0.region?.startsWith("upstream") || v0.region?.startsWith("downstream") ? <> · <strong>Distance:</strong> {annotatedDistance(v0)}</> : null}</li>
                  <li>
                    <strong title={statesInfo(celltype)}>
                      {cellLabel} chromatin state (predicted):
                    </strong>{" "}{na(v0.state?.[FIELD[celltype]])}
                    {" "}· <strong title={`Open-chromatin region of ${cellLabel} that the variant overlaps (the candidate elements used by CisLink and for the Hi-C interactions)`}>Candidate element:</strong>{" "}
                    {v0.legacy ? "NA" : el ? `chr${g.chr}:${fmtInt(el[0] + 1)}-${fmtInt(el[1])}` : "not in a candidate element"}
                  </li>
                </ul>
                <table className="table variant-allele-table">
                  <thead>
                    <tr>
                      <th>Allele</th>
                      <th className="variant-id-col">Variant ID</th>
                      <th>Change</th>
                      <th title="Alternate-allele frequency in 1000 Genomes Phase 3, all samples">1000G AF</th>
                      <th title="Alternate-allele frequency in gnomAD, all samples">gnomAD AF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {alleles.map((v) => {
                      const c = consequence(v);
                      const fine = fineBy[v.variantID] || [];
                      return (
                        <tr key={v.variantID} className={fine.length ? "variant-allele-fine" : undefined}
                          title={fine.length ? "In a credible set (fine-mapping below)" : undefined}>
                          <td title={`${v.ref} > ${v.alt}`}>{shortAllele(v.ref)} &gt; <span className="variant-alt">{shortAllele(v.alt)}</span></td>
                          <td className="variant-id-col">{v.variantID}</td>
                          <td title={c.full}>{c.text}{v.region !== v0.region ? ` (${v.region})` : ""}</td>
                          <td title={v.kg?.all === undefined ? "not observed in 1000 Genomes" : ""}>{v.kg?.all === undefined ? "—" : fmtFreq(v.kg.all)}</td>
                          <td title={v.gnomad?.all === undefined ? "not observed in gnomAD" : ""}>{v.gnomad?.all === undefined ? "—" : fmtFreq(v.gnomad.all)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {alleles.filter((v) => fineBy[v.variantID]).map((v) => (
                  <p key={v.variantID} className="variant-fine-line">
                    <strong>Fine-mapped allele {shortAllele(v.ref)} &gt; {shortAllele(v.alt)}:</strong>{" "}
                    {fineBy[v.variantID].map((cs, i) => (
                      <span key={cs.cs_uid}>
                        {i > 0 ? "; " : ""}
                        <Link className="phenotype-link" to={`/loci/${cs.locus_id}?celltype=${celltype}`}>{cs.phenotype_id}</Link>
                        {" "}<span className="variant-muted">({cs.locus_id}, credible set {setNumber(cs.cs_uid)}, PIP {cs.pip.toFixed(2)})</span>
                      </span>
                    ))}
                  </p>
                ))}
                {withFreq.length > 0 && (
                  <details className="variant-pop-freq" open={withFreq.length === 1 && alleles.length === 1}>
                    <summary>Population frequencies{withFreq.length < alleles.length ? ` (alleles observed in 1000 Genomes or gnomAD)` : ""}</summary>
                    <table className="table variant-allele-table">
                      <thead>
                        <tr>
                          <th rowSpan={2}>Population</th>
                          {withFreq.map((v) => <th key={v.variantID} colSpan={2}>{shortAllele(v.ref)} &gt; {shortAllele(v.alt)}</th>)}
                        </tr>
                        <tr>
                          {withFreq.map((v) => [<th key={`${v.variantID}-kg`}>1000G</th>, <th key={`${v.variantID}-gn`}>gnomAD</th>])}
                        </tr>
                      </thead>
                      <tbody>
                        {POPULATIONS.map(([label, kg, gnomad]) => (
                          <tr key={label}>
                            <td>{label}</td>
                            {withFreq.map((v) => [
                              <td key={`${v.variantID}-kg`}>{v.kg ? fmtFreq(v.kg[kg]) : "—"}</td>,
                              <td key={`${v.variantID}-gn`}>{v.gnomad ? fmtFreq(v.gnomad[gnomad]) : "—"}</td>,
                            ])}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                )}
              </div>
            );
          })}
          <p className="phenotype-note variant-allele-note">
            Alleles at this position; frequencies are of the alternate allele (— not observed in 1000 Genomes or gnomAD).
            A shaded row is an allele in a credible set of the atlas phenotypes; the genes below are linked to the position in {cellLabel}.
          </p>
        </div>
      )}

      {data && (
        <div className="variant-links">
          <h3 className="variant-section-title">Genes linked to {Id} in {cellLabel}</h3>
          <ul className="variant-summary">
            <li>
              <strong>Fine-mapping:</strong>{" "}
              {data.credibleSets.length === 0 ? "not in a credible set of the atlas phenotypes." : data.credibleSets.map((c, i) => (
                <span key={`${c.cs_uid}-${c.variant_hg38}`}>
                  {i > 0 ? "; " : ""}
                  <Link className="phenotype-link" to={`/loci/${c.locus_id}?celltype=${celltype}`}>{c.locus_id}</Link>{" "}
                  <span className="variant-muted">({c.phenotype_id}, credible set {setNumber(c.cs_uid)}, PIP {c.pip.toFixed(2)}<SetChips set={c} />)</span>
                </span>
              ))}
            </li>
            <li>
              <strong>Candidate element:</strong>{" "}
              {data.element?.linked
                ? `${data.chr}:${fmtInt(data.element.el_start + 1)}-${fmtInt(data.element.el_end)} (open chromatin in ${cellLabel}, ${data.element.measured === false
                  ? "with no measured pair with a gene; linked to the genes below by CisLink-Extended predictions only" : "assigned to the genes below"})`
                : unlinked
                ? `${data.chr}:${fmtInt(data.element.el_start + 1)}-${fmtInt(data.element.el_end)} (open chromatin in ${cellLabel}); the element has no pair with a gene${tier === "bin" ? ", and the genes below are the promoters in contact with the variant's 5-kb bin" : ""}`
                : tier === "bin"
                ? `${variantdata[0].legacy ? "none assigned to a gene" : "the variant is not in a candidate element"}; the genes below are the promoters in contact with the variant's 5-kb bin`
                : `${variantdata[0].legacy ? "none assigned to a gene" : "the variant is not in a candidate element"}, and its 5-kb bin has no significant promoter contact`}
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
                <strong>{unlinked ? "Hi-C contact of the variant's 5-kb bin" : "Hi-C contact, not in a candidate element"}</strong>:{" "}
                {unlinked ? "the variant's candidate element has no pair with a gene" : "the variant is outside the candidate elements"}, and its
                5-kb bin has a significant contact with a promoter of the gene. All variants of an element or of a bin share these
                values. <strong>Contact TSS</strong>: the TSS whose promoter is in contact, when it is not the nearest one.
                {hasExtended && <> <strong>CisLink-Extended (element)</strong>: the link score of the variant&apos;s candidate element with the gene,
                  scored at the element centre (element-level, not at the variant), as a percentile among all element-gene pairs of {cellLabel},
                  and the element&apos;s rank among the elements scored for the gene. <strong>CisLink-predicted links</strong> are links in the top 2% of
                  CisLink-Extended without a significant Hi-C interaction.{celltype === "Osteocyte" ? <> ◇ depends on predicted marks: the link
                  enters or leaves the top 2%, or the first rank among the gene&apos;s elements, with the osteoblast&apos;s measured marks
                  (hover for the values).</> : null}</>}
                {hasCislink && <> <strong>CisLink-Base</strong>: score of the gene where this variant is the driving variant of its credible set ({BASE_MARKS_TEXT}; † the set has no variant with PIP above 0.1).</>}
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
                      {hasExtended && <th title="CisLink-Extended score of the variant's candidate element with the gene, scored at the element centre: percentile in the cell type (rank of the element among the gene's elements)">CisLink-Extended, element-level (percentile in cell)</th>}
                      {hasCislink && <th title="CisLink-Base score of the gene where this variant is the driving variant of its credible set">CisLink-Base</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {genes.map((g) => {
                      const cls = g.class || (g.tier === "bin" ? "distal" : null);
                      const tested = cls === "distal" && g.q !== undefined;
                      return (
                        <tr key={g.gene} className={`variant-gene-${g.tier}${g.class === "predicted" ? " variant-gene-predicted" : ""}`}>
                          <td><Link className="phenotype-link" to={`/genes/${g.gene}?celltype=${celltype}`}>{g.gene}</Link></td>
                          <td>{evidence(g, unlinked)}</td>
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
                          {hasExtended && (
                            <td>
                              {g.extended_percentile === undefined ? "" : <>{fmtPercentile(g.extended_percentile)}<MarksDiamond o={g.obmarks} />{" "}
                                <span className="variant-muted">(rank {g.extended_rank_in_gene} of {g.n_elements_of_gene})</span></>}
                            </td>
                          )}
                          {hasCislink && (
                            <td>
                              {g.cislink ? (
                                <Link className="phenotype-link" to={`/loci/${g.cislink.locus_id}?celltype=${celltype}`}
                                  title={`${g.cislink.phenotype_id}: rank ${g.cislink.rank} among the candidate genes of the credible set`}>
                                  <BaseScore score={g.cislink.score} allVariants={g.cislink.used_all_variants === true} />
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

      {data && showallele && ((data.cislinkScores || []).some((r) => r.variant_hg38 === showallele.variantID) ? (
        <VariantCislink rows={data.cislinkScores.filter((r) => r.variant_hg38 === showallele.variantID)} celltype={celltype} />
      ) : data.credibleSets.some((c) => c.variant_hg38 === showallele.variantID) ? (
        // a fine-mapped variant without scores: all its credible sets have no gene ranking (low purity; their variants
        // are not scored); or it enters no ranking (Tier 2: PIP at most 0.1 in a set that has a variant above 0.1; only
        // the variants that enter a ranking are scored); or no protein-coding gene lies within 1 Mb (gene deserts)
        <div className="variant-cislink">
          <h3 className="variant-section-title">CisLink scores of this variant</h3>
          <p className="phenotype-note">
            {(() => {
              const sets = data.credibleSets.filter((c) => c.variant_hg38 === showallele.variantID);
              if (sets.every((c) => c.unranked)) return "Its credible sets have low purity, so their candidate genes are not ranked and their variants have no CisLink scores.";
              if (sets.every((c) => c.unranked || c.in_ranking === false)) return UNSCORED_BELOW_PIP_TEXT;
              return "No protein-coding gene has a transcription start site within 1 Mb of this variant, so CisLink gives it no scores.";
            })()}
          </p>
        </div>
      ) : null)}

      {data && showallele && (
        <IgvVariant variant={showallele} celltype={celltype} cellLabel={cellLabel} data={data} />
      )}
    </div>
  );
};

export default Variants;
