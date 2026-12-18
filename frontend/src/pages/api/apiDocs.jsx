import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../downloads/downloads.css";
import { DOWNLOADS_AVAILABLE } from "../downloads/downloadsConfig.js";

// API documentation, generated from public/api/openapi.json (scripts/api/build_openapi.py).
const API = import.meta.env.VITE_EXPRESS_URL;

const ApiDocs = () => {
  const [spec, setSpec] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    document.title = "API | MSK 3D Epigenome Atlas";
    fetch("/api/openapi.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setSpec)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="api-page"><p className="downloads-error">The API description could not be loaded ({error}).</p></div>;
  if (!spec) return <div className="api-page"><p>Loading…</p></div>;

  return (
    <div className="api-page">
      <h1 className="api-header">API</h1>
      <p className="api-intro">{spec.info.description}</p>
      <p className="api-intro">
        Base URL: <code>{API}</code>. The machine-readable description is{" "}
        <a href="/api/openapi.json">openapi.json</a> (OpenAPI {spec.openapi}). Errors are returned as{" "}
        <code>{'{"error": {"status": 400, "message": "..."}}'}</code>. Every change to a <code>/v1</code> response is
        dated in the list of changes below. Bulk data files are listed on the{" "}
        <Link to="/downloads">download page</Link>{DOWNLOADS_AVAILABLE ? "" : " and will be available on publication"}.
      </p>
      {(spec["x-changelog"] || []).length > 0 ? (
        <details className="api-changelog">
          <summary>Changes</summary>
          {spec["x-changelog"].map((c) => (
            <div key={c.date}>
              <strong>{c.date}</strong>
              <ul>{c.changes.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          ))}
        </details>
      ) : null}
      {Object.entries(spec.paths).map(([path, { get }]) => (
        <section key={path} className="api-endpoint">
          <h2>{get.summary}</h2>
          <p>
            <span className="api-path">GET {path}</span>
          </p>
          <p>{get.description}</p>
          {get.parameters.length > 0 ? (
            <table className="api-params">
              <thead>
                <tr><th>Parameter</th><th>In</th><th>Required</th><th>Description</th></tr>
              </thead>
              <tbody>
                {get.parameters.map((p) => (
                  <tr key={p.name}>
                    <td><code>{p.name}</code></td>
                    <td>{p.in}</td>
                    <td>{p.required ? "yes" : "no"}</td>
                    <td>
                      {p.description}
                      {p.schema?.enum ? `: ${p.schema.enum.join(", ")}` : ""}
                      {p.schema?.maximum ? ` (max ${p.schema.maximum})` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <div>Example:</div>
          <pre>{`curl '${API}${get["x-example-request"]}'`}</pre>
          <details>
            <summary>Example response (lists shortened)</summary>
            <pre>{JSON.stringify(get.responses["200"].content["application/json"].example, null, 2)}</pre>
          </details>
        </section>
      ))}
    </div>
  );
};

export default ApiDocs;
