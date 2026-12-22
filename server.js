import express from "express";

const app = express();               // server banaya
app.use(express.json());             // JSON body padhne ke liye

// test karne wale isi se check karenge ki app zinda hai
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

const PORT = process.env.PORT || 3000;   // Render apna PORT deta hai
app.listen(PORT, () => console.log("Server running on " + PORT));