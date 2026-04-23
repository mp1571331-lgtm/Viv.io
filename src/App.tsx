/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from "react";
import { GoogleGenAI } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import { 
  Sparkles, 
  Image as ImageIcon, 
  Download, 
  Maximize2,
  Loader2,
  LogIn,
  LogOut,
  User as UserIcon,
  Trash2,
  Edit2,
  Library,
  X,
  Settings2,
  Square,
  RectangleHorizontal,
  RectangleVertical,
  Minus,
  Key
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { 
  ChatInput, 
  ChatInputSubmit, 
  ChatInputTextArea 
} from "@/src/components/ui/chat-input";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged,
  doc,
  setDoc,
  getDoc,
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  deleteDoc
} from "@/src/lib/firebase";
import { ImageEditor } from "@/src/components/ImageEditor";
import { User } from "firebase/auth";

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

// Utility to get authenticated AI instance
const getAI = (customKeyOverride?: string | null) => {
  // Respect the manual override first, then platform/env key
  const apiKey = customKeyOverride || process.env.API_KEY || process.env.GEMINI_API_KEY;
  return new GoogleGenAI({ apiKey });
};

// Utility to compress base64 image
const compressImage = async (base64Str: string, quality = 0.7, mimeType = "image/jpeg"): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0);
      resolve(canvas.toDataURL(mimeType, quality));
    };
  });
};

interface GeneratedImage {
  id: string;
  url: string;
  prompt: string;
  enhancedPrompt: string;
  timestamp: number;
  userId: string;
}

const SystemHeartbeat = () => {
  const [uptime, setUptime] = useState(0);
  const [linkId] = useState(() => `VX-${Math.floor(Math.random() * 900) + 100}`);

  useEffect(() => {
    const interval = setInterval(() => setUptime(prev => prev + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (totalSeconds: number) => {
    const h = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
    const m = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
    const s = (totalSeconds % 60).toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  return (
    <div className="hidden sm:flex flex-col gap-1.5 px-3 py-2 bg-black/40 border border-cyan-500/20 rounded-lg shadow-[0_0_15px_rgba(6,182,212,0.05)] backdrop-blur-md">
      <div className="flex justify-between items-center gap-6">
        <span className="font-mono text-[8.5px] text-zinc-500 tracking-widest uppercase">
          LINK_ID: <span className="text-cyan-400 drop-shadow-[0_0_2px_rgba(6,182,212,0.8)]">{linkId}</span>
        </span>
        <span className="font-mono text-[8.5px] text-zinc-500 tracking-widest uppercase">
          UPTIME: <span className="text-cyan-400 drop-shadow-[0_0_2px_rgba(6,182,212,0.8)]">{formatTime(uptime)}</span>
        </span>
      </div>
      <div className="relative w-full h-[12px] overflow-hidden flex items-center">
        {/* Base reference line */}
        <div className="absolute inset-0 top-1/2 -translate-y-1/2 h-[1px] w-full bg-cyan-500/10" />
        {/* Animated SVG Waveform */}
        <svg 
          className="absolute h-full w-[200%] animate-waveform text-cyan-400" 
          viewBox="0 0 200 12" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="1.2"
          preserveAspectRatio="none"
          style={{ filter: "drop-shadow(0 0 3px rgba(6,182,212, 0.6))" }}
        >
          <path d="M0,6 L40,6 L45,2 L50,10 L55,6 L90,6 L95,6 L100,6 L140,6 L145,2 L150,10 L155,6 L190,6 L195,6 L200,6" />
        </svg>
      </div>
    </div>
  );
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentImage, setCurrentImage] = useState<GeneratedImage | null>(null);
  const [history, setHistory] = useState<GeneratedImage[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  
  // Advanced Generation Settings
  const [aspectRatio, setAspectRatio] = useState<"1:1" | "4:3" | "3:4" | "16:9" | "9:16">("1:1");
  const [stylePreset, setStylePreset] = useState<string>("none");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [outputFormat, setOutputFormat] = useState<"image/png" | "image/jpeg" | "image/webp">("image/jpeg");
  const [showAdvanced, setShowAdvanced] = useState(false);
  
  // Toggles
  const [enhanceMode, setEnhanceMode] = useState(true);
  const [hdMode, setHdMode] = useState(false);
  const [hasPersonalKey, setHasPersonalKey] = useState(false);
  
  // Custom Raw API Key State (persisted)
  const [manualApiKey, setManualApiKey] = useState(() => localStorage.getItem("viv_manual_api_key") || "");
  const [useManualApiKey, setUseManualApiKey] = useState(() => localStorage.getItem("viv_use_manual_api_key") === "true");

  useEffect(() => {
    localStorage.setItem("viv_manual_api_key", manualApiKey);
  }, [manualApiKey]);

  useEffect(() => {
    localStorage.setItem("viv_use_manual_api_key", String(useManualApiKey));
  }, [useManualApiKey]);

  const isOverrideActive = (useManualApiKey && manualApiKey.trim().length > 0) || hasPersonalKey;

  useEffect(() => {
    const checkKey = async () => {
      try {
        if (window.aistudio?.hasSelectedApiKey) {
          const hasKey = await window.aistudio.hasSelectedApiKey();
          setHasPersonalKey(hasKey);
        }
      } catch (e) {
        console.warn("Key check failed", e);
      }
    };
    checkKey();
    const interval = setInterval(checkKey, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleLinkPersonalKey = async () => {
    if (window.aistudio?.openSelectKey) {
      await window.aistudio.openSelectKey();
      // Assume success as per skill recommendation
      setHasPersonalKey(true);
    }
  };

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
      if (currentUser) {
        // Ensure user profile exists in Firestore
        const userRef = doc(db, "users", currentUser.uid);
        const userDoc = await getDoc(userRef);
        if (!userDoc.exists()) {
          await setDoc(userRef, {
            uid: currentUser.uid,
            email: currentUser.email,
            createdAt: Date.now(),
          });
        }

        // Subscribe to user's history
        const historyQuery = query(
          collection(db, "users", currentUser.uid, "history"),
          orderBy("timestamp", "desc")
        );
        
        const unsubscribeHistory = onSnapshot(historyQuery, (snapshot) => {
          const images = snapshot.docs.map(doc => ({
            ...doc.data(),
            id: doc.id
          } as GeneratedImage));
          setHistory(images);
        });

        return () => unsubscribeHistory();
      } else {
        setHistory([]);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      toast.success("Welcome back!");
    } catch (error) {
      console.error("Login error:", error);
      toast.error("Failed to sign in.");
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setCurrentImage(null);
      toast.success("Logged out successfully.");
    } catch (error) {
      console.error("Logout error:", error);
      toast.error("Failed to sign out.");
    }
  };

  const handleSubmit = async () => {
    if (!prompt.trim()) return;
    if (!user) {
      toast.error("Please sign in to generate images.");
      return;
    }

    setIsGenerating(true);
    const toastId = toast.loading("Searching the void...");

    try {
      let finalPrompt = prompt;
      let enhancedPrompt = "Manual Mode";

      // Step 1: AI Prompt Enhancement
      if (enhanceMode) {
        try {
          const enhancementResponse = await getAI(useManualApiKey ? manualApiKey : null).models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: {
              systemInstruction: "You are a specialized vision-materialization logic core. YOUR ONLY TASK is to output EXCLUSIVELY an image generation prompt. DO NOT use conversational language. DO NOT greet. DO NOT explain. DO NOT say 'Here is your prompt'. If the user says 'hi' or greets you, IGNORE IT and materialize a prompt for 'A cybernetic garden of light'. ONLY OUTPUT THE PROMPT. NO INTRO OR OUTRO.",
            }
          });
          
          let rawEnhanced = enhancementResponse.text || prompt;
          
          // Post-process to remove common conversational starters if they leak
          const garbageStarters = ["hi there", "hello", "how can i help", "certainly", "here is", "ok, here is", "the prompt is"];
          let cleanedEnhanced = rawEnhanced.toLowerCase();
          for (const starter of garbageStarters) {
            if (cleanedEnhanced.startsWith(starter)) {
              if (cleanedEnhanced.length < 50) { // Likely just a greeting
                 rawEnhanced = "A visual exploration of " + prompt;
              }
            }
          }

          enhancedPrompt = rawEnhanced;
          finalPrompt = enhancedPrompt;
        } catch (enhanceError: any) {
          console.warn("Enhancement engines exhausted. Falling back to core prompt.", enhanceError);
          // If enhancement fails due to quota, we just use the original prompt silently
          enhancedPrompt = "Limit Reached";
          finalPrompt = prompt;
        }
      }

      // Step 2: Quality/UI Improvement Injector
      if (hdMode) {
        finalPrompt = `${finalPrompt}, highly detailed, 8k resolution, cinematic lighting, masterpiece, professional aesthetic, sharp focus`;
      }
      
      // Step 2.1: Style Preset Injector
      const stylePrompts: Record<string, string> = {
        cinematic: "cinematic film still, high dynamic range, detailed textures, professional color grading",
        digital_art: "digital art, concept art, hyperdetailed, vibrant colors, intricate patterns",
        photorealistic: "photorealistic, shot on 35mm lens, f/1.8, realistic skin textures, natural lighting",
        anime: "anime style, high quality cel shading, vibrant colors, expressive features",
        brutalist: "brutalist architecture style, raw concrete, geometric shadows, industrial atmosphere"
      };

      if (stylePreset !== "none" && stylePrompts[stylePreset]) {
        finalPrompt = `${finalPrompt}, ${stylePrompts[stylePreset]}`;
      }

      // Negative prompt handling via text prompt injection (many models support this via keyword)
      if (negativePrompt.trim()) {
        finalPrompt = `${finalPrompt} [negative prompt: ${negativePrompt}]`;
      }

      // Step 3: Generate image
      const imageResponse = await getAI(useManualApiKey ? manualApiKey : null).models.generateContent({
        model: "gemini-2.5-flash-image",
        contents: {
          parts: [{ text: finalPrompt }]
        },
        config: {
          imageConfig: { 
            aspectRatio: aspectRatio
          }
        }
      });

      let base64Image = "";
      let refusalReason = "";

      if (imageResponse.candidates && imageResponse.candidates.length > 0) {
        const candidate = imageResponse.candidates[0];
        
        if (candidate.finishReason === "SAFETY") {
          refusalReason = "The vision was blocked by safety filters. Try a different prompt.";
        }

        for (const part of candidate.content.parts) {
          if (part.inlineData) {
            base64Image = `data:image/png;base64,${part.inlineData.data}`;
          } else if (part.text) {
            // Filter out conversational filler common in LLM refusals/replies
            const text = part.text;
            if (text.toLowerCase().includes("how can i help") || text.toLowerCase().includes("hi there")) {
              refusalReason = "The neural engine returned a conversational response instead of an image. This often happens with overly vague or restricted prompts.";
            } else {
              refusalReason = text;
            }
          }
        }
      }

      if (!base64Image) {
        throw new Error(refusalReason || "Model failed to materialize image data.");
      }

      // Map mimeType to quality (PNG shouldn't have lossy quality applied in the same way, but toDataURL handles it)
      const quality = outputFormat === "image/png" ? 1.0 : 0.6;
      
      // Compress/Convert image for Firestore (1MB limit)
      const optimizedImage = await compressImage(base64Image, quality, outputFormat);

      // Save to Firestore
      const imageRef = await addDoc(collection(db, "users", user.uid, "history"), {
        url: optimizedImage,
        prompt,
        enhancedPrompt: enhanceMode ? enhancedPrompt : "Direct Generation",
        timestamp: Date.now(),
        userId: user.uid
      });

      const newImage: GeneratedImage = {
        id: imageRef.id,
        url: optimizedImage,
        prompt,
        enhancedPrompt: enhanceMode ? enhancedPrompt : "Manual Control",
        timestamp: Date.now(),
        userId: user.uid
      };
      
      setCurrentImage(newImage);
      setPrompt("");
      toast.success("Vision captured!", { id: toastId });
    } catch (error: any) {
      console.error("Generation error:", error);
      
      let errorMessage = "Failed to generate vision.";
      const errorStr = JSON.stringify(error).toUpperCase();
      const errorMsg = (error?.message || "").toUpperCase();
      
      if (
        errorStr.includes("RESOURCE_EXHAUSTED") || 
        errorMsg.includes("RESOURCE_EXHAUSTED") ||
        errorStr.includes("429") ||
        errorMsg.includes("429") ||
        error?.status === "RESOURCE_EXHAUSTED" || 
        error?.code === 429 ||
        error?.error?.code === 429
      ) {
        errorMessage = "Daily Limit Reached.";
      } else if (errorStr.includes("REQUESTED ENTITY WAS NOT FOUND") || errorMsg.includes("NOT_FOUND")) {
        errorMessage = "Neural Link Invalid. Please re-authorize in Settings.";
        if (window.aistudio?.openSelectKey) {
           window.aistudio.openSelectKey();
        }
      } else if (error?.message) {
        errorMessage = error.message;
      }
      
      toast.error(errorMessage, { id: toastId, duration: 6000 });
    } finally {
      setIsGenerating(false);
    }
  };

  const deleteFromHistory = async (imageId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, "users", user.uid, "history", imageId));
      if (currentImage?.id === imageId) setCurrentImage(null);
      toast.success("Removed from history.");
    } catch (error) {
      toast.error("Failed to delete.");
    }
  };

  const handleSaveEdit = async (url: string) => {
    if (!user || !currentImage) return;
    try {
      const quality = outputFormat === "image/png" ? 1.0 : 0.6;
      const optimizedUrl = await compressImage(url, quality, outputFormat);
      const historyCol = collection(db, "users", user.uid, "history");
      const editedRef = await addDoc(historyCol, {
        prompt: `(Edited) ${currentImage.prompt}`,
        enhancedPrompt: currentImage.enhancedPrompt,
        url: optimizedUrl,
        timestamp: Date.now(),
        userId: user.uid
      });
      
      setCurrentImage({
        ...currentImage,
        id: editedRef.id,
        url: optimizedUrl,
        timestamp: Date.now(),
      });
      setIsEditing(false);
      toast.success("Edit saved to history!");
    } catch (error) {
      console.error("Save edit error:", error);
      toast.error("Failed to save edit.");
    }
  };

  const downloadImage = (url: string, filename: string) => {
    const link = document.createElement("a");
    link.href = url;
    
    // Determine the actual extension from the data URL to ensure accuracy
    let ext = "jpg";
    if (url.startsWith("data:image/png")) ext = "png";
    if (url.startsWith("data:image/webp")) ext = "webp";
    
    const baseName = filename.split(".")[0];
    link.download = `${baseName}.${ext}`;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-orange-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen">
      <div className="atmosphere-bg" />
      <Toaster position="top-center" theme="dark" closeButton />
      
      {isEditing && currentImage && (
        <ImageEditor 
          image={currentImage.url} 
          onSave={handleSaveEdit} 
          onCancel={() => setIsEditing(false)} 
        />
      )}

      {/* Header Profile & Logo */}
      <header className="p-6 flex items-center justify-between z-50">
        <div className="flex items-center gap-6">
          <button 
            onClick={() => setIsHistoryOpen(true)}
            className="flex items-center gap-3 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 transition-all group"
          >
            <Library size={18} className="text-zinc-500 group-hover:text-orange-500 transition-colors" />
            <span className="hardware-label hidden sm:inline">Registry</span>
          </button>
          <div className="h-4 w-[1px] bg-zinc-800" />
          <div className="flex flex-col">
            <h1 className="text-2xl font-black tracking-tighter italic text-cyan-500 flex items-center gap-2 hover-glitch select-none" data-text="VIV.IO">
              VIV.IO
              <span className="inline-block py-0.5 px-2 bg-cyan-500 text-black not-italic rounded text-[10px] font-bold">V2</span>
            </h1>
            <span className="hardware-label text-[8px]">Vision Interface Console</span>
          </div>
        </div>

        {!user ? (
          <button 
            onClick={handleLogin}
            className="flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-white text-black font-bold text-sm hover:bg-zinc-200 transition-all shadow-[0_0_20px_rgba(255,255,255,0.1)] active:scale-95"
          >
            Sign In
          </button>
        ) : (
          <div className="flex items-center gap-4">
            <SystemHeartbeat />
            <div className="w-10 h-10 rounded-xl glass-panel flex items-center justify-center overflow-hidden border border-cyan-500/20 shadow-[0_0_15px_rgba(6,182,212,0.1)] relative group">
              <div className="absolute inset-0 ring-inset ring-1 ring-cyan-500/30 rounded-xl z-10 pointer-events-none transition-all group-hover:ring-cyan-500/60" />
              <img 
                src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`} 
                alt="Avatar" 
                className="w-full h-full object-cover" 
              />
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-4 relative overflow-hidden">
        <AnimatePresence mode="wait">
          {!currentImage && !isGenerating ? (
            <motion.div 
              key="hero"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="text-center max-w-2xl px-4 relative"
            >
              <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[1px] h-24 bg-gradient-to-t from-zinc-800 to-transparent" />
              <h1 className="text-[12vw] font-black tracking-tighter uppercase leading-[0.8] mb-8 select-none metal-text">
                Vision <br />
                <span className="italic text-cyan-500 drop-shadow-[0_0_10px_rgba(6,182,212,0.5)]">Labs</span>
              </h1>
              <div className="flex justify-center mb-12">
                <button 
                  onClick={handleLinkPersonalKey}
                  className={cn(
                    "group relative flex items-center gap-3 px-6 py-2 rounded-full border transition-all duration-300 ease-premium",
                    isOverrideActive 
                      ? "bg-cyan-500/10 border-cyan-500/50 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.2)]" 
                      : "bg-black/50 border-white/10 text-zinc-400 hover:text-white hover:border-white/30 hover:bg-black"
                  )}
                >
                  <div className={cn(
                    "w-1.5 h-1.5 rounded-full transition-colors duration-500", 
                    isOverrideActive ? "bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(34,211,238,0.8)]" : "bg-zinc-700"
                  )} />
                  <span className="text-[10px] font-black uppercase tracking-widest">
                    {isOverrideActive ? "Neural Override Active" : "Inject Custom API Key"}
                  </span>
                </button>
              </div>
              {!user && (
                <button 
                  onClick={handleLogin}
                  className="px-10 py-4 bg-orange-600 hover:bg-orange-500 text-white font-black uppercase tracking-widest text-xs rounded-2xl shadow-[0_20px_40px_rgba(234,88,12,0.2)] transition-all active:scale-95"
                >
                  Initialize Interface
                </button>
              )}
            </motion.div>
          ) : (
            <motion.div 
              key="result"
              initial={{ opacity: 0, scale: 0.98, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="w-full max-w-6xl flex flex-col lg:flex-row gap-12 items-start"
            >
              {/* Image Frame */}
              <div 
                className={cn(
                  "relative group w-full lg:w-[640px] glass-panel rounded-[2rem] overflow-hidden shadow-2xl flex items-center justify-center transition-all duration-500 ease-premium",
                  aspectRatio === "1:1" && "aspect-square",
                  aspectRatio === "4:3" && "aspect-[4/3]",
                  aspectRatio === "3:4" && "aspect-[3/4]",
                  aspectRatio === "16:9" && "aspect-[16/9]",
                  aspectRatio === "9:16" && "aspect-[9/16]"
                )}
              >
                {isGenerating && (
                   <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#030303]/90 backdrop-blur-2xl z-20">
                      <div className="flex flex-col items-center gap-12">
                        <motion.div 
                          animate={{ 
                            height: [20, 60, 20],
                            opacity: [0.2, 0.5, 0.2]
                          }}
                          transition={{ 
                            duration: 4,
                            repeat: Infinity,
                            ease: "easeInOut"
                          }}
                          className="w-[1px] bg-white"
                        />
                        <div className="flex flex-col items-center gap-2">
                          <span className="text-[10px] font-mono tracking-[0.3em] text-zinc-500 uppercase">Materializing from void...</span>
                          <span className="text-[8px] font-mono text-zinc-700 tracking-widest uppercase">System_State: Entropic_Synthesis</span>
                        </div>
                        <div className="flex gap-2">
                          {[0, 1, 2].map((i) => (
                            <motion.div
                              key={i}
                              animate={{ 
                                opacity: [0.1, 0.4, 0.1],
                                scale: [1, 1.2, 1]
                              }}
                              transition={{ 
                                duration: 3,
                                repeat: Infinity,
                                delay: i * 0.8,
                                ease: "linear"
                              }}
                              className="w-1 h-1 rounded-full bg-zinc-600"
                            />
                          ))}
                        </div>
                      </div>
                   </div>
                )}
                
                {currentImage && (
                  <>
                    <img 
                      src={currentImage.url} 
                      alt="Neural Output" 
                      className={cn(
                        "w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105",
                        isGenerating && "opacity-20 blur-2xl saturate-0"
                      )}
                      referrerPolicy="no-referrer"
                    />
                    
                    {/* Floating Controls Overlay */}
                    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 p-2 bg-black/40 backdrop-blur-3xl rounded-2xl border border-white/10 opacity-0 group-hover:opacity-100 translate-y-4 group-hover:translate-y-0 transition-all duration-300">
                      <button 
                        onClick={() => downloadImage(currentImage.url, `vivio-${currentImage.id}.jpg`)}
                        className="p-3 bg-white text-black rounded-xl hover:bg-zinc-200 transition-colors shadow-lg"
                      >
                        <Download size={20} />
                      </button>
                      <button 
                        onClick={() => setIsEditing(true)}
                        className="p-3 bg-zinc-800 text-white rounded-xl hover:bg-zinc-700 transition-colors"
                      >
                        <Edit2 size={20} />
                      </button>
                      <div className="w-[1px] h-6 bg-zinc-700 mx-1" />
                      <button 
                        onClick={() => window.open(currentImage.url, '_blank')}
                        className="p-3 bg-zinc-800 text-white rounded-xl hover:bg-zinc-700 transition-colors"
                      >
                        <Maximize2 size={20} />
                      </button>
                    </div>

                    {/* Corner Labels */}
                    <div className="absolute top-6 left-6 pointer-events-none">
                      <span className="hardware-label text-[8px] opacity-40">Obj_ID: {currentImage.id.slice(0, 8)}</span>
                    </div>
                  </>
                )}
              </div>

              {/* Data Panel */}
              <div className="flex-1 w-full space-y-12 py-4">
                {currentImage && (
                  <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="space-y-10"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                         <div className="status-dot bg-orange-500 shadow-[0_0_8px_rgba(234,88,12,0.6)]" />
                         <span className="hardware-label">Neural Materialization</span>
                      </div>
                      <h2 className="text-4xl font-black tracking-tight leading-[1.1] text-white">
                        {currentImage.prompt}
                      </h2>
                    </div>

                    <div className="space-y-4">
                      <span className="hardware-label text-zinc-600">Expansion Log</span>
                      <div className="glass-panel p-6 rounded-3xl relative overflow-hidden group">
                        <div className="absolute top-0 left-0 w-1 h-full bg-orange-600/40" />
                        <p className="text-zinc-400 text-sm leading-relaxed italic font-mono selection:bg-orange-500/30">
                          {currentImage.enhancedPrompt}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-10 border-t border-zinc-900">
                      <div className="flex items-center gap-4">
                         <div className="w-12 h-12 rounded-xl glass-panel flex items-center justify-center border border-white/5 shadow-inner">
                            <UserIcon className="w-6 h-6 text-zinc-500" />
                         </div>
                         <div className="flex flex-col">
                            <span className="hardware-label text-[8px] text-zinc-600">Authorized Operator</span>
                            <span className="text-sm font-bold tracking-tight text-zinc-300">{user?.displayName || 'Archivist'}</span>
                         </div>
                      </div>
                      <button 
                        onClick={() => deleteFromHistory(currentImage.id)}
                        className="p-3 text-zinc-700 hover:text-red-500 transition-all hover:bg-red-500/5 rounded-xl active:scale-90"
                      >
                        <Trash2 size={20} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Sidebar: Registry */}
      <AnimatePresence>
        {isHistoryOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[90]"
              onClick={() => setIsHistoryOpen(false)}
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="fixed left-0 top-0 bottom-0 w-full max-w-sm glass-panel z-[100] p-8 flex flex-col gap-8 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex flex-col">
                  <span className="hardware-label">System File</span>
                  <h2 className="text-2xl font-black italic tracking-tighter text-orange-500">Registry</h2>
                </div>
                <button 
                  onClick={() => setIsHistoryOpen(false)}
                  className="p-3 hover:bg-white/5 rounded-xl transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto registry-scroll pr-2 space-y-6">
                {history.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center opacity-20 text-center gap-4">
                    <Library size={64} strokeWidth={1} />
                    <p className="hardware-label">Registry Empty</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-6">
                    {history.map((img) => (
                      <motion.div
                        layoutId={img.id}
                        key={img.id}
                        onClick={() => {
                          setCurrentImage(img);
                          setIsHistoryOpen(false);
                        }}
                        className="group relative aspect-square rounded-3xl overflow-hidden cursor-pointer border border-white/5 hover:border-orange-500/50 transition-all shadow-xl active:scale-95"
                      >
                        <img src={img.url} alt={img.prompt} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent opacity-0 group-hover:opacity-100 transition-opacity p-6 flex flex-col justify-end">
                          <p className="text-[10px] text-zinc-300 line-clamp-2 font-mono leading-relaxed uppercase tracking-tighter">{img.prompt}</p>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteFromHistory(img.id);
                          }}
                          className="absolute top-4 right-4 p-2 bg-black/40 backdrop-blur-xl rounded-xl text-white opacity-0 group-hover:opacity-100 transition-all hover:bg-red-500/20 hover:text-red-400"
                        >
                          <Trash2 size={16} />
                        </button>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-8 border-t border-white/5">
                <div className="flex items-center gap-4 p-4 rounded-3xl bg-white/5 border border-white/5">
                  <div className="w-12 h-12 rounded-2xl bg-orange-500/10 flex items-center justify-center text-orange-500 font-black relative">
                    {user?.email?.[0].toUpperCase() || 'V'}
                    <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 border-4 border-[#030303] rounded-full" />
                  </div>
                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="text-xs font-black tracking-tight truncate uppercase italic">{user?.email?.split('@')[0]}</span>
                    <span className="hardware-label text-[8px]">Op_Status: Online</span>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="p-3 text-zinc-500 hover:text-white transition-colors hover:bg-white/5 rounded-xl"
                  >
                    <LogOut size={20} />
                  </button>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Input Area */}
      <footer className="w-full p-6 pb-20 flex flex-col items-center gap-6 z-50">
        {user && !isGenerating && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex gap-2 p-1.5 bg-zinc-900/40 backdrop-blur-3xl rounded-3xl border border-white/5 shadow-2xl"
          >
            <button 
              onClick={() => setEnhanceMode(!enhanceMode)}
              className={cn(
                "flex items-center gap-2 px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all",
                enhanceMode 
                  ? "bg-orange-600/10 text-orange-500 shadow-[inset_0_0_20px_rgba(234,88,12,0.1)]" 
                  : "text-zinc-600 hover:text-zinc-400"
              )}
            >
              <div className={cn("w-1.5 h-1.5 rounded-full status-dot", enhanceMode ? "bg-orange-500 animate-pulse" : "bg-zinc-800")} />
              Neural Enhance
            </button>
            <div className="w-[1px] h-8 bg-zinc-800/50 my-auto" />
            <button 
              onClick={() => setHdMode(!hdMode)}
              className={cn(
                "flex items-center gap-2 px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all",
                hdMode 
                  ? "bg-white/5 text-white" 
                  : "text-zinc-600 hover:text-zinc-400"
              )}
            >
              <div className={cn("w-1.5 h-1.5 rounded-full status-dot", hdMode ? "bg-white animate-pulse" : "bg-zinc-800")} />
              Visual Polish
            </button>
            <div className="w-[1px] h-8 bg-zinc-800/50 my-auto" />
            <button 
              onClick={() => setShowAdvanced(!showAdvanced)}
              className={cn(
                "flex items-center gap-2 px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all",
                showAdvanced 
                  ? "bg-zinc-800 text-zinc-300" 
                  : "text-zinc-600 hover:text-zinc-400"
              )}
            >
              <Settings2 size={14} className={cn(showAdvanced && "text-orange-500")} />
              Settings
            </button>
          </motion.div>
        )}

        <AnimatePresence>
          {showAdvanced && user && !isGenerating && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-2xl glass-panel rounded-[2rem] p-6 mb-2 grid grid-cols-1 md:grid-cols-2 gap-8 shadow-xl border border-white/5"
            >
              <div className="space-y-4">
                <span className="hardware-label text-zinc-600">Aspect Ratio</span>
                <div className="flex flex-wrap gap-2">
                  {(["1:1", "4:3", "3:4", "16:9", "9:16"] as const).map((ratio) => (
                    <button
                      key={ratio}
                      onClick={() => setAspectRatio(ratio)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-mono border transition-all",
                        aspectRatio === ratio 
                          ? "bg-orange-500/10 border-orange-500/30 text-orange-500" 
                          : "bg-white/5 border-white/5 text-zinc-500 hover:text-zinc-300"
                      )}
                    >
                      {ratio === "1:1" && <Square size={12} />}
                      {(ratio === "4:3" || ratio === "16:9") && <RectangleHorizontal size={12} />}
                      {(ratio === "3:4" || ratio === "9:16") && <RectangleVertical size={12} />}
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <span className="hardware-label text-zinc-600">Style Blueprint</span>
                <select 
                  value={stylePreset}
                  onChange={(e) => setStylePreset(e.target.value)}
                  className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-2 text-xs font-mono text-zinc-300 focus:outline-none focus:border-orange-500/30 transition-all appearance-none cursor-pointer"
                >
                  <option value="none">Raw Neutral</option>
                  <option value="cinematic">Cinematic Film</option>
                  <option value="digital_art">Digital Abstract</option>
                  <option value="photorealistic">Photorealistic</option>
                  <option value="anime">Anime / Cel</option>
                  <option value="brutalist">Brutalist / Raw</option>
                </select>
              </div>

              <div className="md:col-span-2 space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <span className="hardware-label text-zinc-600">Exclusion Logic (Negative Prompt)</span>
                  <span className="text-[8px] font-mono text-zinc-700 uppercase tracking-widest">Optional</span>
                </div>
                <div className="relative">
                  <Minus className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-700" size={14} />
                  <input 
                    type="text"
                    value={negativePrompt}
                    onChange={(e) => setNegativePrompt(e.target.value)}
                    placeholder="Blurry, distorted, text, low quality..."
                    className="w-full bg-white/5 border border-white/5 rounded-2xl pl-10 pr-4 py-3 text-xs font-mono text-zinc-300 placeholder:text-zinc-800 focus:outline-none focus:border-orange-500/20 transition-all"
                  />
                </div>
              </div>

              <div className="md:col-span-2 space-y-4 pt-2">
                <span className="hardware-label text-zinc-600">Materialization Format (Export)</span>
                <div className="flex gap-4">
                  {(["image/png", "image/jpeg", "image/webp"] as const).map((fmt) => (
                    <button
                      key={fmt}
                      onClick={() => setOutputFormat(fmt)}
                      className={cn(
                        "flex-1 px-4 py-2 rounded-xl text-[10px] font-mono border transition-all uppercase tracking-widest",
                        outputFormat === fmt 
                          ? "bg-orange-600/10 border-orange-500/30 text-orange-500" 
                          : "bg-white/5 border-white/5 text-zinc-500 hover:text-zinc-300"
                      )}
                    >
                      {fmt === "image/png" ? "PNG" : fmt === "image/jpeg" ? "JPG" : "WEBP"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2 space-y-4 pt-4 border-t border-white/5">
                <div className="flex items-center justify-between">
                  <span className="hardware-label text-cyan-500 font-bold bg-cyan-500/10 px-2 py-1 rounded">NEURAL AUTHENTICATION</span>
                  <button
                    onClick={() => setUseManualApiKey(!useManualApiKey)}
                    className={cn(
                      "relative inline-flex h-4 w-8 items-center rounded-full transition-colors",
                      useManualApiKey ? "bg-cyan-500" : "bg-black"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-3 w-3 transform rounded-full bg-zinc-200 transition-transform",
                        useManualApiKey ? "translate-x-4" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>
                <AnimatePresence>
                  {useManualApiKey && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden space-y-2"
                    >
                      <div className="relative">
                        <Key className="absolute left-4 top-1/2 -translate-y-1/2 text-cyan-500" size={14} />
                        <input 
                          type="password"
                          value={manualApiKey}
                          onChange={(e) => setManualApiKey(e.target.value)}
                          placeholder="Enter Personal Gemini Key..."
                          className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-xs font-mono text-zinc-300 placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500/50 focus:shadow-[inset_0_2px_10px_rgba(0,0,0,0.5),0_0_15px_rgba(6,182,212,0.2)] transition-all ease-premium"
                        />
                      </div>
                      <p className="text-[9px] text-zinc-500 font-mono leading-relaxed px-1">
                        MATERIALIZATION NOTE: Local browser injection. Overrides default API link. Never transmitted to registry servers.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className={cn(
          "w-full max-w-4xl relative overflow-hidden transition-all duration-500 ease-premium rounded-xl border bg-black/60 shadow-[inset_0_2px_20px_rgba(0,0,0,0.8)] backdrop-blur-xl h-[60px]",
          prompt.length > 0 || isGenerating ? "border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.3),inset_0_2px_20px_rgba(0,0,0,0.8)]" : "border-white/10"
        )}>
          {!user ? (
            <div className="flex items-center justify-between h-full px-6 text-center">
              <p className="text-zinc-500 text-xs font-mono">System locked. Authorize to access terminal payload.</p>
              <button 
                onClick={handleLogin} 
                className="px-6 py-2 bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 font-mono font-bold uppercase tracking-widest text-[10px] rounded hover:bg-cyan-500 hover:text-black transition-all active:scale-95 shadow-[0_0_15px_rgba(6,182,212,0.2)]"
              >
                Authenticate
              </button>
            </div>
          ) : (
            <div className="flex items-center w-full h-full pr-1.5 pl-4 relative">
              <ChatInput
                variant="unstyled"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onSubmit={handleSubmit}
                loading={isGenerating}
                onStop={() => setIsGenerating(false)}
                className="flex-1 bg-transparent border-none focus:ring-0 text-cyan-50 relative z-10 h-full flex items-center justify-center flex-row"
              >
                {prompt.length === 0 && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none font-mono text-zinc-500 text-[11px] tracking-widest uppercase flex items-center opacity-80" style={{ paddingLeft: 'inherit' }}>
                    COMMAND_IN &gt; awaiting_coordinates...<span className="animate-blink inline-block w-1.5 h-3 bg-cyan-500/80 ml-1 translate-y-[1px]" />
                  </div>
                )}
                
                <ChatInputTextArea 
                  placeholder="" 
                  className="flex-1 w-full h-full py-4 text-cyan-50 font-mono text-[13px] tracking-tight selection:bg-cyan-500/30 resize-none bg-transparent placeholder-transparent focus:outline-none"
                  maxLength={500}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (prompt.trim() && !isGenerating) handleSubmit();
                    }
                  }}
                />
                
                {/* Embedded Telemetry Data */}
                <div className="absolute right-[114px] bottom-1.5 pointer-events-none text-[8px] font-mono text-zinc-600 tracking-widest uppercase bg-black/40 px-1 rounded border border-white/5">
                  DATA_SIZE: {prompt.length}/500_BITS
                </div>

                {/* Integrated Execute Button */}
                <button 
                  onClick={(e) => { e.preventDefault(); handleSubmit(); }}
                  disabled={!prompt.trim() || isGenerating}
                  className={cn(
                    "h-[48px] px-5 ml-2 shrink-0 bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 font-mono text-[10px] uppercase tracking-widest font-bold rounded-lg transition-all ease-premium flex items-center justify-center min-w-[100px] z-10",
                    !prompt.trim() && !isGenerating 
                      ? "opacity-40 pointer-events-none" 
                      : "hover:bg-cyan-500 hover:text-black hover:shadow-[0_0_15px_rgba(6,182,212,0.6)] cursor-pointer"
                  )}
                >
                  {isGenerating ? (
                    <span className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_currentColor]" />
                      PRCSG
                    </span>
                  ) : (
                     "EXECUTE"
                  )}
                </button>
              </ChatInput>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
