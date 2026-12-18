import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./phenotypes.css";
import { TierIntro, Tier1Text, Tier2Text } from "./tierText";
import { tierHeading } from "./phenotypeShared";

const TIER_TEXT = { 1: Tier1Text, 2: Tier2Text };
const byName = (a, b) => a.localeCompare(b, "en", { sensitivity: "base" });

// /phenotypes: Tier 1, then Tier 2, each grouped by category (categories and names in alphabetical order)
const PhenotypeList = () => {
    const [phenotypes, setPhenotypes] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        fetch(`${import.meta.env.VITE_EXPRESS_URL}/phenotypes`)
            .then((res) => (res.ok ? res.json() : Promise.reject(res.statusText)))
            .then(setPhenotypes)
            .catch(() => setError("Could not load phenotypes"));
    }, []);

    if (error) return <h1 className="phenotype-h1">{error}</h1>;
    if (!phenotypes) return <h1 className="phenotype-h1">Loading...</h1>;

    const byTier = {};
    for (const p of phenotypes) {
        ((byTier[p.tier] ??= {})[p.category] ??= []).push(p);
    }
    const tiers = Object.keys(byTier).map(Number).sort((a, b) => a - b);
    return (
        <div className="phenotype-page">
            <h1 className="phenotype-h1">Phenotypes</h1>
            <p className="phenotype-note">
                <TierIntro total={phenotypes.length} aboutLink />
            </p>
            {tiers.map((tier) => {
                const categories = byTier[tier];
                const n = Object.values(categories).reduce((s, l) => s + l.length, 0);
                const Text = TIER_TEXT[tier];
                return (
                    <section key={tier} className="phenotype-tier" id={`tier-${tier}`}>
                        <h2 className="phenotype-tier-h2">{tierHeading(tier, n)}</h2>
                        {Text && <p className="phenotype-note"><Text /></p>}
                        {Object.keys(categories).sort(byName).map((category) => (
                            <section key={category}>
                                <h3 className="phenotype-h3">{category} ({categories[category].length})</h3>
                                <ul className="phenotype-list">
                                    {[...categories[category]].sort((a, b) => byName(a.name, b.name)).map((p) => (
                                        <li key={p.phenotype_id}>
                                            <Link to={`/phenotypes/${p.phenotype_id}`}>{p.name}</Link>
                                            <span className="phenotype-meta" title={p.tier_note || ""}>
                                                Tier {p.tier} · {p.n_loci} loci, {p.n_credible_sets} credible sets
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ))}
                    </section>
                );
            })}
        </div>
    );
};

export default PhenotypeList;
