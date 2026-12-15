import "./footer.css";

const Footer = () => {
  return (
    <footer className="footer">
      <p>
        © {new Date().getFullYear()} Musculoskeletal 3D Epigenome Atlas. Code: MIT · Data: CC BY 4.0 with
        third-party exceptions (see <a href="/downloads">Downloads</a>)
      </p>
    </footer>
  );
};

export default Footer;
