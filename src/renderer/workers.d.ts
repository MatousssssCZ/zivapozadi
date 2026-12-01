// Vite: Web Worker vložený do balíčku (blob URL – funguje i při načtení aplikace ze souboru)
declare module '*?worker&inline' { const WorkerCtor: { new (): Worker }; export default WorkerCtor; }
