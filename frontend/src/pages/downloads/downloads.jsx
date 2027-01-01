import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./downloads.css";
import { DOWNLOADS_AVAILABLE } from "./downloadsConfig.js";

// Download page, generated from the release manifest (scripts/release/build_release.py writes it to
// public/downloads/manifest.json). Files are served by the backend host under <base_path>/<path>. A file marked
// available_now (documentation, such as the model card of the imputed osteocyte-lineage tracks) is served by the
// website at its url before publication; everything else follows DOWNLOADS_AVAILABLE.
const API = import.meta.env.VITE_EXPRESS_URL;
const ON_PUBLICATION = "Data files will be available on publication.";

const formatSize = (bytes) => {
  if (bytes === null || bytes === undefined) return "";
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  if (bytes >= 1e3) return `${(bytes / 1e3).toFixed(0)} kB`;
  return `${bytes} B`;
};

const STATUS_LABEL = DOWNLOADS_AVAILABLE
  ? { included: "available", listed: "at release", pending: "pending" }
  : { included: "on publication", listed: "on publication", pending: "pending" };

// the full MD5 of a file, selectable, with a copy button (navigator.clipboard needs a secure page; the text can always be
// selected by hand)
const Md5 = ({ value }) => {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  const copy = () => navigator.clipboard?.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {});
  return (
    <>
      <code className="downloads-md5-value">{value}</code>
      {navigator.clipboard ? <button type="button" className="downloads-copy" onClick={copy} aria-label={`Copy MD5 ${value}`}>{copied ? "Copied" : "Copy"}</button> : null}
    </>
  );
};

const Downloads = () => {
  const [manifest, setManifest] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    document.title = "Downloads | MSK 3D Epigenome Atlas";
    fetch("/downloads/manifest.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setManifest)
      .catch((e) => setError(e.message));
  }, []);

  const groups = useMemo(() => {
    if (!manifest) return [];
    const byCategory = new Map();
    for (const f of manifest.files) {
      if (!byCategory.has(f.category)) byCategory.set(f.category, []);
      byCategory.get(f.category).push(f);
    }
    return [...byCategory.entries()];
  }, [manifest]);

  if (error) return <div className="downloads-page"><p className="downloads-error">The file list could not be loaded ({error}).</p></div>;
  if (!manifest) return <div className="downloads-page"><p>Loading…</p></div>;

  const base = `${API}/${manifest.base_path}`;
  const t = manifest.totals;
  const now = manifest.files.filter((f) => f.available_now && f.url);
  const fileLink = (f) => (f.available_now && f.url ? f.url : DOWNLOADS_AVAILABLE && f.status === "included" ? `${base}/${f.path}` : null);
  return (
    <div className="downloads-page">
      <h1 className="downloads-header">Downloads</h1>
      {!DOWNLOADS_AVAILABLE && <p className="downloads-unpublished">{ON_PUBLICATION} The list below shows the files of release {manifest.release} with their data dictionaries.
        {now.length > 0 && <> Available now: {now.map((f, i) => <span key={f.path}>{i > 0 ? ", " : ""}<a href={f.url}>{f.description.split(":")[0].toLowerCase()}</a></span>)}.</>}</p>}
      <p className="downloads-intro">
        Release <strong>{manifest.release}</strong> of the atlas. Data: the atlas&apos;s own outputs are licensed under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>; third-party
        data remain under their original terms, named for each file below and in the release{" "}
        {DOWNLOADS_AVAILABLE ? <a href={`${base}/LICENSE`}>LICENSE</a> : "LICENSE"};
        genome build {manifest.genome}. Each file has a data dictionary in the release README and in{" "}
        {DOWNLOADS_AVAILABLE ? <a href={`${base}/manifest.json`}>manifest.json</a> : "manifest.json"}. Please cite the atlas and the original sources listed in{" "}
        {DOWNLOADS_AVAILABLE ? <a href={`${base}/sources.tsv`}>sources.tsv</a> : "sources.tsv"}. For programmatic queries see the <Link to="/api">API</Link>.
      </p>
      {DOWNLOADS_AVAILABLE ? (
      <p className="downloads-totals">
        {t.included.files} files available now ({formatSize(t.included.bytes)}), {t.listed.files} published with the
        release ({formatSize(t.listed.bytes)}), {t.pending.files} pending.
      </p>
      ) : (
      <p className="downloads-totals">
        {t.included.files + t.listed.files} files ({formatSize(t.included.bytes + t.listed.bytes)}) published with the paper, {t.pending.files} pending.
      </p>
      )}
      {DOWNLOADS_AVAILABLE && <div className="downloads-howto">
        <div>Download one file and check it:</div>
        <pre>{`wget -c ${base}/interactions/Osteoblast.element_gene.tsv.gz\nmd5sum interactions/Osteoblast.element_gene.tsv.gz   # compare with MD5SUMS`}</pre>
        <div>Download every available file:</div>
        <pre>{`wget -c -x -nH --cut-dirs=3 -B ${base}/ -i ${base}/files.txt\nmd5sum -c MD5SUMS`}</pre>
        <div>Variant annotation files are bgzip-compressed with a tabix index, so a region can be read without downloading the file:</div>
        <pre>{`tabix -h ${base}/variant_annotation/chr11.tsv.gz 11:68300000-68310000`}</pre>
      </div>}
      {groups.map(([category, files]) => (
        <section key={category} className="downloads-section">
          <h2>{category}</h2>
          <div className="downloads-table-wrap">
          <table className="downloads-table">
            <thead>
              <tr>
                <th>File</th>
                <th>Description</th>
                <th>Format</th>
                <th>Size</th>
                <th>MD5</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.path} className={`downloads-${f.status}`}>
                  <td className="downloads-file" data-label="File">
                    {fileLink(f) ? <a href={fileLink(f)}>{f.path}</a> : <span>{f.path}</span>}
                  </td>
                  <td data-label="Description">
                    {f.description}
                    {f.note ? <div className="downloads-note">{f.note}</div> : null}
                    {f.columns && f.columns.length > 0 ? (
                      <div className="downloads-note">Columns: {f.columns.join(", ")}</div>
                    ) : null}
                    <div className="downloads-note">{f.analysis}; {f.licence}{f.date ? `; ${f.date}` : ""}</div>
                    {(f.third_party || []).map((t) => (
                      <div key={t.scope} className="downloads-note">Third-party: {t.source} ({t.terms}): {t.scope}</div>
                    ))}
                  </td>
                  <td data-label="Format">{f.format}</td>
                  <td className="downloads-size" data-label="Size">{formatSize(f.size)}</td>
                  <td className="downloads-md5" data-label="MD5"><Md5 value={f.md5} /></td>
                  <td data-label="Status">{f.available_now && f.url ? "available now" : STATUS_LABEL[f.status] || f.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      ))}
    </div>
  );
};

export default Downloads;
