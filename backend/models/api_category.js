import mongoose from "mongoose";
const { Schema } = mongoose;

// const api_categorySchema = new Schema({
//     name: {type: String, index: true},
// }, {
//     collection:'api_category'
// });
// the text index on name, declared once: `index: true, text: true` on the field and schema.index({ name: "text" })
// both declared it (mongoose warned about a duplicate at start-up); the database has exactly this index (name_text)
const api_categorySchema = new Schema({
    name: { type: String },
}, {
    collection: 'api_category'
});
api_categorySchema.index({ name: 'text' });
const Api_category = mongoose.model('Api_category', api_categorySchema);

export default Api_category;