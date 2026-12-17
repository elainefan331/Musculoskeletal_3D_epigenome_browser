import { Link } from "react-router-dom";
import { variantName, positionName } from "./phenotypeShared.js";

// a lead or driving variant, named by its rsID or the normalised variant ID, linked to its variant page; a variant with
// neither (known only by its position) is shown as chr:position without a link
const VariantLink = ({ rsid, id, celltype, chrom, pos }) => {
    const name = variantName(rsid, id);
    if (!name) {
        const p = positionName(chrom, pos);
        return p ? <span title="Position only (GRCh38): the variant has no rsID and could not be matched to the variant annotation">{p}</span> : null;
    }
    return <Link className="phenotype-link" to={`/variants/${name}${celltype ? `?celltype=${celltype}` : ""}`}>{name}</Link>;
};

export default VariantLink;
