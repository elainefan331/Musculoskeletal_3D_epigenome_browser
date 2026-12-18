import { Link } from "react-router-dom";

// Tier definitions shared by the Phenotypes and About pages, worded as in the atlas manuscript (MANUSCRIPT.md,
// Phenotypes and fine-mapping); update both together.
export const TierIntro = ({ total, aboutLink = false }) => (
    <>
        The atlas presents {total ? `${total} ` : ""}musculoskeletal phenotypes in two tiers that differ in how their
        credible sets were obtained. Everything after fine-mapping is the same for both: candidate genes are scored with
        CisLink-Base and CisLink-Extended in the five cell types and ranked with PoPS v0.2 where genome-wide summary
        statistics exist, and all coordinates are GRCh38.
        {aboutLink && <> <Link to="/about#tiers">How the tiers are defined</Link>.</>}
    </>
);

export const Tier1Text = () => (
    <>
        Phenotypes curated by the Musculoskeletal Knowledge Portal that have a GWAS of European-ancestry UK Biobank
        participants (SNP-heritability z-score of at least 6), whose heritability is enriched in the regulatory elements of
        at least one atlas cell type, and that are not genetically correlated at 0.9 or more with another Tier 1
        phenotype. Credible sets come from SuSiE with UK Biobank LD: published in-sample fine-mapping for heel bone
        mineral density (eBMD), and our own SuSiE-RSS for the others.
    </>
);

export const Tier2Text = () => (
    <>
        All other musculoskeletal phenotypes. These are fracture and right-hand grip strength, fine-mapped like Tier 1 but
        without enrichment in an atlas cell type, and the musculoskeletal traits of the GWAS Catalog, one study per trait.
        Following Open Targets, each study is fine-mapped with the most reliable method its data allow: SuSiE with a
        matching LD panel, the published SuSiE fine-mapping of the Million Veteran Program, approximate Bayes factors
        (ABF) for other studies with genome-wide summary statistics, or PICS from reported lead variants. Every credible
        set is labelled with its method. Tier 2 credible sets are approximate and meant for exploration.
    </>
);
