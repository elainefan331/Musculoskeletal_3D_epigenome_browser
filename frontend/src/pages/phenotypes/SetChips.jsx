import { setChips } from "./phenotypeShared.js";

// A credible set's fine-mapping and purity as short labels separated by " · "; details on hover (title) and in the
// legend under the list. Warning labels (approximate methods, LD mismatch, low purity) are amber with dark text.
// `part`: "purity" shows only the purity / size labels, "method" only the others (fine-mapping method, LD, flags,
// population); all labels when omitted.
const SetChips = ({ set, lead = true, part }) => setChips(set)
    .filter((c) => (part === "purity" ? c.purity : part === "method" ? !c.purity : true))
    .map((c, i) => (
        <span key={c.text}>
            {lead || i > 0 ? " · " : ""}
            <span className={`set-chip${c.warn ? " set-chip-warn" : ""}`} title={c.info || undefined} aria-label={c.info ? `${c.text}: ${c.info}` : undefined}>
                {c.text}
            </span>
        </span>
    ));

export default SetChips;
