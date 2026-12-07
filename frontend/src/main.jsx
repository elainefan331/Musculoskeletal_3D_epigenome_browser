import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
import { BrowserRouter } from "react-router-dom";
import Navigation from "./pages/navigation/navigation.jsx";
import Footer from "./components/Footer/footer.jsx";

ReactDOM.createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <Navigation />
    <App />
    <Footer />
  </BrowserRouter>
);
