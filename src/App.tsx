import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { GoogleGenAI } from "@google/genai";
import { ImagePlus, Search, Loader2, LogIn, LogOut, Cloud, Image as ImageIcon } from "lucide-react";
import { toast, Toaster } from "sonner";
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
} from "@/src/lib/firebase";
import { User } from "firebase/auth";

type PhotoItem = {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
  hash: string;
  vector: number[];
  aiTags: string[];
};

type MatchResult = PhotoItem & { score: number; reason: string };

const getAI = () => {
  const key = process.env.API_KEY || process.env.GEMINI_API_KEY;
  return key ? new GoogleGenAI({ apiKey: key }) : null;
};

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const buildImageSignature = async (dataUrl: string) => {
  const img = new Image();
  img.src = dataUrl;
  await new Promise((resolve) => (img.onload = resolve));

  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, 16, 16);
  const px = ctx.getImageData(0, 0, 16, 16).data;

  const gray: number[] = [];
  const vector = [0, 0, 0, 0, 0, 0];

  for (let i = 0; i < px.length; i += 4) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray.push(lum);

    vector[0] += r;
    vector[1] += g;
    vector[2] += b;
    vector[3] += Math.abs(r - g);
    vector[4] += Math.abs(g - b);
    vector[5] += Math.abs(r - b);
  }

  const avg = gray.reduce((a, b) => a + b, 0) / gray.length;
  const hash = gray.map((g) => (g > avg ? "1" : "0")).join("");
  const normalized = vector.map((v) => v / 256);

  return { hash, vector: normalized };
};

const hammingDistance = (a: string, b: string) => {
  let d = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) d++;
  }
  return d + Math.abs(a.length - b.length);
};

const cosine = (a: number[], b: number[]) => {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
};

const extractAiTags = async (dataUrl: string): Promise<string[]> => {
  const ai = getAI();
  if (!ai) return [];
  try {
    const base64 = dataUrl.split(",")[1];
    const result = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        { inlineData: { data: base64, mimeType: "image/jpeg" } },
        { text: "Return 6 short comma-separated tags that describe this image content only." },
      ],
    });
    const text = result.text ?? "";
    return text
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 6);
  } catch {
    return [];
  }
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [matches, setMatches] = useState<MatchResult[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      setPhotos([]);
      return;
    }
    const q = query(collection(db, "users", user.uid, "photos"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      setPhotos(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoItem, "id">) }))
      );
    });
    return () => unsub();
  }, [user]);

  const handleLogin = async () => {
    await signInWithPopup(auth, googleProvider);
    toast.success("Signed in.");
  };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Only image files are allowed.");
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const { hash, vector } = await buildImageSignature(dataUrl);
      const aiTags = await extractAiTags(dataUrl);
      await addDoc(collection(db, "users", user.uid, "photos"), {
        name: file.name,
        dataUrl,
        createdAt: Date.now(),
        hash,
        vector,
        aiTags,
      });
      toast.success("Image saved to cloud gallery.");
    } catch (err) {
      toast.error("Upload failed.");
      console.error(err);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleFindSimilar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Search image must be an image file.");
      return;
    }
    if (!photos.length) {
      toast.error("Upload photos first.");
      return;
    }

    setSearching(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const target = await buildImageSignature(dataUrl);
      const targetTags = await extractAiTags(dataUrl);

      const scored = photos
        .map((p) => {
          const ham = hammingDistance(target.hash, p.hash);
          const hashScore = 1 - ham / target.hash.length;
          const vecScore = cosine(target.vector, p.vector);
          const overlap = targetTags.filter((t) => p.aiTags?.includes(t)).length;
          const tagScore = targetTags.length ? overlap / targetTags.length : 0;

          const score = hashScore * 0.5 + vecScore * 0.35 + tagScore * 0.15;
          const samePhoto = ham <= 4;

          return {
            ...p,
            score,
            reason: samePhoto ? "Likely the same photo (very close hash)." : "Visually similar (AI + pixel features).",
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 8);

      setMatches(scored);
      toast.success("Similarity search completed.");
    } catch (err) {
      toast.error("Could not search image.");
      console.error(err);
    } finally {
      setSearching(false);
      e.target.value = "";
    }
  };

  const stats = useMemo(() => ({ total: photos.length }), [photos.length]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-6">
      <Toaster richColors />
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex items-center justify-between border border-zinc-800 rounded-2xl p-4 bg-zinc-900/70">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><Cloud className="h-6 w-6 text-cyan-400" /> AI Image Cloud Vault</h1>
            <p className="text-zinc-400 text-sm">Store images only. Find same and similar photos with AI-assisted matching.</p>
          </div>
          {user ? (
            <button onClick={() => signOut(auth)} className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center gap-2">
              <LogOut className="h-4 w-4" /> Logout
            </button>
          ) : (
            <button onClick={handleLogin} className="px-3 py-2 rounded-lg bg-cyan-500 text-black hover:bg-cyan-400 flex items-center gap-2">
              <LogIn className="h-4 w-4" /> Login with Google
            </button>
          )}
        </header>

        {loading ? <div className="text-zinc-400">Loading...</div> : null}

        {user && (
          <>
            <section className="grid md:grid-cols-2 gap-4">
              <label className="border border-zinc-800 rounded-xl p-4 bg-zinc-900 cursor-pointer hover:border-cyan-500/40">
                <div className="flex items-center gap-2 font-semibold"><ImagePlus className="h-4 w-4" /> Upload image to cloud</div>
                <p className="text-xs text-zinc-400 mt-1">Only image files are accepted.</p>
                <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
              </label>

              <label className="border border-zinc-800 rounded-xl p-4 bg-zinc-900 cursor-pointer hover:border-cyan-500/40">
                <div className="flex items-center gap-2 font-semibold"><Search className="h-4 w-4" /> Find same/similar photo</div>
                <p className="text-xs text-zinc-400 mt-1">Upload a query image to compare with your cloud gallery.</p>
                <input type="file" accept="image/*" className="hidden" onChange={handleFindSimilar} />
              </label>
            </section>

            {(uploading || searching) && (
              <div className="flex items-center gap-2 text-sm text-cyan-300"><Loader2 className="h-4 w-4 animate-spin" /> Processing image with AI...</div>
            )}

            <section className="border border-zinc-800 rounded-xl p-4 bg-zinc-900/70">
              <h2 className="font-semibold flex items-center gap-2"><ImageIcon className="h-4 w-4" /> Cloud Gallery ({stats.total})</h2>
              <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {photos.map((p) => (
                  <div key={p.id} className="rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950">
                    <img src={p.dataUrl} alt={p.name} className="w-full h-40 object-cover" />
                    <div className="p-2 text-xs space-y-1">
                      <p className="truncate">{p.name}</p>
                      <button
                        onClick={() => deleteDoc(doc(db, "users", user.uid, "photos", p.id))}
                        className="text-rose-400 hover:text-rose-300"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="border border-zinc-800 rounded-xl p-4 bg-zinc-900/70">
              <h2 className="font-semibold">Top Similar Results</h2>
              <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {matches.map((m) => (
                  <div key={m.id} className="rounded-lg overflow-hidden border border-cyan-900 bg-zinc-950">
                    <img src={m.dataUrl} alt={m.name} className="w-full h-40 object-cover" />
                    <div className="p-2 text-xs">
                      <p className="truncate">{m.name}</p>
                      <p className="text-cyan-300">Score: {(m.score * 100).toFixed(1)}%</p>
                      <p className="text-zinc-400">{m.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
