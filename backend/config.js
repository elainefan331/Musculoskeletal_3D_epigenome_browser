// export const PORT = 5555;
import "dotenv/config";
// Environment
export const NODE_ENV = process.env.NODE_ENV || "development";
// Server Configuration
export const PORT = process.env.PORT || 5555;
// Address to listen on. nginx proxies to 127.0.0.1:5555, so the backend is not reachable from the network directly
// (otherwise it would bypass nginx's TLS and rate limiting). Set HOST=0.0.0.0 only for a local test without nginx.
export const HOST = process.env.HOST || "127.0.0.1";

// Database Configuration
const db_ip = process.env.MONGO_IP;
const db_port = process.env.MONGO_PORT;
const db_name = process.env.MONGO_DB;
const db_user = process.env.MONGO_USER;
const db_password = process.env.MONGO_PWD;
const MONGO_URI = `${db_ip}:${db_port}`;
export const db_URI = `mongodb://${db_user}:${db_password}@${MONGO_URI}/${db_name}`;

// Collection that holds the variant annotation. The final annotation is loaded into a new collection
// (scripts/import_variants.js) and this setting is pointed at it, so the previous collection stays as it is
// until the new one has been checked. The default is the collection the site serves (the January test load in
// `variant` is retired), so a missing setting never selects a retired collection.
export const VARIANT_COLLECTION = process.env.VARIANT_COLLECTION || "variant_v2";

// Collection of the per-variant CisLink scores (A36 section 4), loaded the same way: a new versioned collection
// (variant_gene_cislink_v1, _v2, ...) by scripts/import_variant_gene_cislink.js, checked, then selected here. The
// default is the version the site serves (v3, poly(A) muscle RNA; v1 is dropped), not an unversioned name.
export const CISLINK_VARIANT_COLLECTION = process.env.CISLINK_VARIANT_COLLECTION || "variant_gene_cislink_v3";

// Osteocyte-lineage CisLink-Extended with the osteoblast's measured marks (A36): loaded into new collections by
// scripts/import_osteocyte_obmarks.js and selected here.
export const OBMARKS_PAIRS_COLLECTION = process.env.OSTEOCYTE_OBMARKS_PAIRS || "osteocyte_obmarks_pairs";
export const OBMARKS_ONLY_COLLECTION = process.env.OSTEOCYTE_OBMARKS_ONLY || "osteocyte_obmarks_only_links";

// Frontend Configuration
export const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

// Log configuration (only in development). The database URI is never logged: it contains the password.
if (NODE_ENV === "development") {
  console.log(`🔧 Environment: ${NODE_ENV}`);
  console.log(`🔧 PORT: ${PORT}`);
  console.log(`🔧 FRONTEND_URL: ${FRONTEND_URL}`);
}
