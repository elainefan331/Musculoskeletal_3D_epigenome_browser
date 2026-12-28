import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { setNumber } from "../phenotypes/phenotypeShared";
import SetChips from "../phenotypes/SetChips.jsx";

const TIER_TITLE = "Tier 1: curated phenotypes fine-mapped with SuSiE and UK Biobank LD. Tier 2: all other musculoskeletal "
  + "phenotypes, fine-mapped with the most reliable method their data allow; approximate, for exploration";

// Tier 1 first, then the largest PIP, then the phenotype name (the Phenotypes page lists Tier 1 first)
const sortSets = (sets, info = {}) => {
  const tier = (c) => c.tier ?? info[c.phenotype_id]?.tier ?? Infinity;
  const name = (c) => c.phenotype_name ?? info[c.phenotype_id]?.name ?? c.phenotype_id;
  return [...sets].sort((a, b) => tier(a) - tier(b) || (b.pip ?? 0) - (a.pip ?? 0) || String(name(a)).localeCompare(String(name(b))));
};

// The credible sets that contain the variant: one row per set. `alleles` (variant ID -> "A > C") adds an allele column
// when the sets hold more than one allele of the position. The phenotype's name and tier come with each set from the
// backend (phenotype_name, tier); a backend without them is completed from the phenotype list.
const FineMappingTable = ({ sets, celltype, alleles = {} }) => {
  const [info, setInfo] = useState({});
  const missing = sets.some((c) => c.tier === undefined || c.phenotype_name === undefined);

  useEffect(() => {
    if (!missing) return undefined;
    let cancelled = false;
    fetch(`${import.meta.env.VITE_EXPRESS_URL}/phenotypes`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => { if (!cancelled) setInfo(Object.fromEntries(list.map((p) => [p.phenotype_id, { name: p.name, tier: p.tier }]))); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [missing]);

  const rows = sortSets(sets, info);
  const showAllele = new Set(rows.map((c) => c.variant_hg38)).size > 1;
  return (
    <div className="phenotype-table-wrapper variant-fm-wrapper">
      <table className="phenotype-table variant-fm-table">
        <thead>
          <tr>
            {showAllele && <th>Allele</th>}
            <th>Phenotype</th>
            <th title={TIER_TITLE}>Tier</th>
            <th>Locus</th>
            <th title="Number of the credible set within its locus (the # of the locus page)">Credible set</th>
            <th title="Posterior inclusion probability of the variant in the credible set">PIP</th>
            <th title="Fine-mapping method, LD, flags and study population of the credible set; hover a label for details">Fine-mapping</th>
            <th title="Purity: the smallest |r| between two variants of the set; below 0.5 = low purity, genes not ranked">Purity</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const name = c.phenotype_name ?? info[c.phenotype_id]?.name ?? c.phenotype_id;
            const tier = c.tier ?? info[c.phenotype_id]?.tier;
            return (
              <tr key={`${c.cs_uid}-${c.variant_hg38}`} className={tier === 2 ? "variant-fm-tier2" : undefined}>
                {showAllele && <td data-label="Allele">{alleles[c.variant_hg38] ?? c.variant_hg38}</td>}
                <td data-label="Phenotype" className="variant-fm-phenotype">
                  <Link className="phenotype-link" to={`/phenotypes/${c.phenotype_id}`} title={c.phenotype_id}>{name}</Link>
                </td>
                <td data-label="Tier" className="variant-fm-short">{tier ?? ""}</td>
                <td data-label="Locus" className="variant-fm-short"><Link className="phenotype-link" to={`/loci/${c.locus_id}?celltype=${celltype}`}>{c.locus_id}</Link></td>
                <td data-label="Credible set" className="variant-fm-short">{setNumber(c.cs_uid)}</td>
                <td data-label="PIP" className="variant-fm-short">{typeof c.pip === "number" ? c.pip.toFixed(2) : ""}</td>
                <td data-label="Fine-mapping" className="variant-fm-chips"><SetChips set={c} lead={false} part="method" /></td>
                <td data-label="Purity" className="variant-fm-chips"><SetChips set={c} lead={false} part="purity" /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default FineMappingTable;
