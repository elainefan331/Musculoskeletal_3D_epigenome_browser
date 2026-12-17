import { setChips } from "./phenotypeShared.js";

// A credible set's fine-mapping and purity as short labels separated by " · "; details on hover (title) and in the
// legend under the list. Warning labels (approximate methods, LD mismatch, low purity) are amber with dark text.
const SetChips = ({ set, lead = true }) => setChips(set).map((c, i) => (
    <span key={c.text}>
        {lead || i > 0 ? " · " : ""}
        <span className={`set-chip${c.warn ? " set-chip-warn" : ""}`} title={c.info || undefined} aria-label={c.info ? `${c.text}: ${c.info}` : undefined}>
            {c.text}
        </span>
    </span>
));

export default SetChips;
