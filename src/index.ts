import express, { type Request, type Response } from "express";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

app.get("/", (_req: Request, res: Response) => {
  res.json({
    message: "AI Hackday Demo API",
    status: "ok",
  });
});

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "healthy" });
});

app.post("/echo", (req: Request, res: Response) => {
  res.json({
    received: req.body,
  });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
