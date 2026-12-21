import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import Autocomplete from "../autocomplete";
import "./home.css";

// Examples from the atlas paper's use cases (Fig. 6); each opens the page it names.
const EXAMPLES = [
  { label: "Phenotype", text: "Heel bone mineral density (eBMD)", to: "/phenotypes/eBMD", note: "425 loci, candidate genes in five cell types" },
  { label: "Phenotype", text: "Appendicular lean mass (Ap-LM)", to: "/phenotypes/Ap-LM", note: "muscle-mass loci" },
  { label: "Locus", text: "eBMD_L0046", to: "/loci/eBMD_L0046?celltype=hMSC", note: "rs1159798 contacts DKK1 338 kb away in hMSC" },
  { label: "Variant", text: "10-52652733-A-C", to: "/variants/10-52652733-A-C?celltype=hMSC", note: "rs1159798, fine-mapped for eBMD (PIP 1.00)" },
  { label: "RSID", text: "rs143384", to: "/variants/rs143384?celltype=hMSC", note: "in a promoter element of GDF5" },
  { label: "Gene", text: "RUNX2", to: "/genes/RUNX2?celltype=Osteoblast", note: "cis-regulatory elements and interactions in osteoblasts" },
];

const Home = () => {
  const [text, setText] = useState("");
  const [category, setCategory] = useState("");
  const [phenotypeId, setPhenotypeId] = useState("");
  const [celltype, setCelltype] = useState("");
  const [cellTypePrompt, setCellTypePrompt] = useState("");
  const [inputPrompt, setInputPrompt] = useState("");
  // check if the suggestions has the same result with user input
  const [suggestions, setSuggestions] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (celltype !== "") {
      setCellTypePrompt("");
    }
    setInputPrompt("");
  }, [celltype, text]);

  // a phenotype found among the suggestions (picked, or typed in full); phenotype pages compare all cell types, so
  // they need no cell type
  const phenotypeMatch = () => {
    if (category === "phenotype") return phenotypeId;
    // `exact`: the text is the whole name, abbreviation or a synonym of the phenotype
    const s = suggestions.find((s) => s.category === "phenotype" && s.exact);
    return s ? s.phenotype_id : "";
  };

  const search = () => {
    const phenotype = phenotypeMatch();
    if (phenotype) {
      navigate(`/phenotypes/${phenotype}`);
      return;
    }
    if (celltype === "") {
      // setPrompt("Please select a cell type");
      setCellTypePrompt("Please select a cell type");
      return;
    } else {
      console.log("category", category);
      console.log("celltype", celltype);
      let selectedCategory = category;
      let searchText = text;
      if (category === "") {
        // Try to find the category based on suggestions
        const suggestion = suggestions.find(
          (suggestion) => suggestion.name.toLowerCase() === text.toLowerCase()
        );
        if (suggestion) {
          selectedCategory = suggestion.category;
          searchText = suggestion.name;
          console.log(searchText);
        } else {
          // selectedCategory = "variant";  // Default to "variant"
          let textLower = text.toLowerCase().trim();
          // let regex = /^(1[0-9]|2[0-4]|[1-9])-.+/;
          let regex = /^[0-9]+-.+/;
          // console.log("Testing regex against:", textLower);  // Debug statement
          // console.log("Regex result:", regex.test(textLower));  // Debug statement
          if (textLower.startsWith("rs") || regex.test(textLower)) {
            selectedCategory = "variant"; // Default to "variant"
          } else {
            setInputPrompt("Please refer to the correct format for searching");
            return;
          }
        }
      }

      let ui_url;
      if (selectedCategory === "gene") {
        ui_url = `/genes/${searchText}?celltype=${celltype}`;
      } else {
        ui_url = `/variants/${searchText}?celltype=${celltype}`;
      }
      navigate(ui_url);
    }
  };

  const handleSelect = (value, category, suggestion) => {
    setText(value);
    setCategory(category);
    setPhenotypeId(category === "phenotype" ? suggestion.phenotype_id : "");
  };

  return (
    <div className="home-page-container">
      <section className="home-page-section">
        <h1 className="home-page-h1">Musculoskeletal 3D Epigenome Atlas</h1>
        <div>
          <img className="dna-img" src="/musc_logo.png" />
        </div>
        <div>
          <div className="home-search-example-container">
            <div className="home-page-search-container">
              <input
                className="search-input"
                placeholder="Search by Variant, RSID, Gene, or Phenotype"
                type="text"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setCategory("");
                  setPhenotypeId("");
                }}
              />
              <select
                className="home-page-select-container"
                defaultValue=""
                disabled={category === "phenotype"}
                title={category === "phenotype" ? "Phenotype pages compare all five cell types" : ""}
                onChange={(e) => setCelltype(e.target.value)}
              >
                <option value="" disabled hidden>
                  Select Cell-Type
                </option>
                <option value="hMSC">hMSC</option>
                <option value="Osteoblast">Osteoblast</option>
                <option value="Osteocyte">Osteocyte-lineage</option>
                <option value="Myoblast">Myoblast</option> {/* ADD */}
                <option value="Myotube">Myotube</option> {/* ADD */}
              </select>
              <button
                className="home-page-search-button"
                onClick={() => search()}
              >
                Search
              </button>
            </div>
            {cellTypePrompt && (
              <div className="prompt-message">{cellTypePrompt}</div>
            )}
            {inputPrompt && <div className="prompt-message">{inputPrompt}</div>}
            {category === "phenotype" && (
              <div className="phenotype-hint">
                No cell type needed: phenotype pages compare all five cell types.
              </div>
            )}
            <Autocomplete
              query={text}
              onSelect={handleSelect}
              setParentSuggestions={setSuggestions}
            />
          </div>
          <div className="home-examples-container">
            <h3>Examples</h3>
            {EXAMPLES.map((e) => (
              <p key={e.label}>
                {e.label}:{" "}
                <Link className="home-example-link" to={e.to}>{e.text}</Link>
                <span className="home-example-note"> · {e.note}</span>
              </p>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
