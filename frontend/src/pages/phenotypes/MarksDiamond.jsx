import { obmarksTitle } from "./phenotypeShared.js";

// ◇ after an osteocyte-lineage CisLink-Extended value whose display depends on the histone marks used (A36 decision 1);
// the tooltip gives the value with the osteoblast's measured marks
const MarksDiamond = ({ o }) => (o?.sensitive ? <span className="marks-diamond" title={obmarksTitle(o)}> ◇</span> : null);

export default MarksDiamond;
