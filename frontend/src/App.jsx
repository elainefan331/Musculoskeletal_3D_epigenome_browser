import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Home from "./pages/home/home.jsx";
import Variants from "./pages/variants/variants.jsx";
import Genes from "./pages/genes/genes.jsx";
import About from "./pages/about/about.jsx";
import Team from "./pages/contact/team.jsx";
import PhenotypeList from "./pages/phenotypes/phenotypeList.jsx";
import Phenotype from "./pages/phenotypes/phenotype.jsx";
import Locus from "./pages/phenotypes/locus.jsx";
import Downloads from "./pages/downloads/downloads.jsx";
import ApiDocs from "./pages/api/apiDocs.jsx";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/variants/:Id" element={<Variants />} />
      <Route path="/genes/:Id" element={<Genes />} />
      {/* the former disease search (whole GWAS Catalog) was replaced by the phenotype pages */}
      <Route path="/diseases/*" element={<Navigate to="/phenotypes" replace />} />
      <Route path="/indexSNP/*" element={<Navigate to="/phenotypes" replace />} />
      <Route path="/phenotypes" element={<PhenotypeList />} />
      <Route path="/phenotypes/:Id" element={<Phenotype />} />
      <Route path="/loci/:Id" element={<Locus />} />
      <Route path="/downloads" element={<Downloads />} />
      <Route path="/api" element={<ApiDocs />} />
      <Route path="/about" element={<About />} />
      <Route path="/team" element={<Team />} />
    </Routes>
  );
}

export default App;
