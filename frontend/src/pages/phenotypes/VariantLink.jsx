import { Link } from "react-router-dom";
import { variantName } from "./phenotypeShared.js";

// a lead or driving variant, named by its rsID or the normalised variant ID, linked to its variant page
const VariantLink = ({ rsid, id, celltype }) => {
    const name = variantName(rsid, id);
    if (!name) return null;
    return <Link className="phenotype-link" to={`/variants/${name}${celltype ? `?celltype=${celltype}` : ""}`}>{name}</Link>;
};

export default VariantLink;
