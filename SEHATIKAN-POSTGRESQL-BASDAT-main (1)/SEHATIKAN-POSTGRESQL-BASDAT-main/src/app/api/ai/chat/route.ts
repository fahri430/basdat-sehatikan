import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 120;

type ChatMessage = { role: "user" | "assistant"; content: string };

export async function POST(request: NextRequest) {
  let body: { messages?: ChatMessage[]; image?: string };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Format pesan tidak valid." }, { status: 400 }); }
  const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
  if (!messages.length || messages.some(m => !m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string" || m.content.length > 5000)) {
    return NextResponse.json({ error: "Pesan kosong atau terlalu panjang." }, { status: 400 });
  }
  if (body.image && (!/^data:image\/(jpeg|png|webp);base64,/.test(body.image) || body.image.length > 7_000_000)) {
    return NextResponse.json({ error: "Foto harus JPG, PNG, atau WebP dengan ukuran maksimal 5 MB." }, { status: 400 });
  }

  const llamaEndpoint = process.env.LLAMA_CPP_URL;
  const ollamaBase = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
  const endpoint = llamaEndpoint || `${ollamaBase}/api/chat`;
  const useLlamaCpp = process.env.AI_LOCAL_PROVIDER !== "ollama" && Boolean(llamaEndpoint);
  const latestWithImage = body.image ? messages.map((message, index) => body.image && index === messages.length - 1 && message.role === "user"
    ? useLlamaCpp
      ? { ...message, content: [{ type: "text", text: message.content }, { type: "image_url", image_url: { url: body.image } }] }
      : { ...message, images: [body.image.split(",")[1] || body.image] }
    : message) : messages;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 110_000);
  try {
    let ollamaModel = process.env.OLLAMA_MODEL || "qwen2.5vl:3b";
    if (!useLlamaCpp) {
      const tagsResponse = await fetch(`${ollamaBase}/api/tags`, { signal: controller.signal });
      if (tagsResponse.ok) {
        const tags = await tagsResponse.json();
        const modelRows = Array.isArray(tags.models) ? tags.models.filter((item: { name?: string }) => item?.name) as Array<{ name: string; capabilities?: string[] }> : [];
        const models = modelRows.map(item => item.name);
        if (!models.length) return NextResponse.json({ error: "Belum ada model Ollama. Jalankan: ollama pull qwen2.5vl:3b" }, { status: 503 });
        const configuredRow = modelRows.find(model => model.name === ollamaModel);
        const configuredSupportsVision = configuredRow?.capabilities?.includes("vision") || /qwen.*vl|llava|gemma3|minicpm.*v|moondream/i.test(ollamaModel);
        const visionRow = modelRows.find(model => model.capabilities?.includes("vision") || /qwen.*vl|llava|gemma3|minicpm.*v|moondream/i.test(model.name));
        if (body.image && !configuredSupportsVision && !visionRow) {
          return NextResponse.json({ error: "Model AI lokal saat ini hanya mendukung chat teks. Foto dapat dianalisis setelah model vision seperti qwen2.5vl selesai terpasang." }, { status: 422 });
        }
        ollamaModel = body.image ? (configuredSupportsVision ? ollamaModel : visionRow?.name || models[0]) : configuredRow?.name || models[0];
      }
    }
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify(useLlamaCpp ? {
        model: "local-model",
        messages: [
          { role: "system", content: "Kamu adalah asisten informasi awal SehatiKan untuk perawatan ikan. Jawab dalam Bahasa Indonesia dengan ramah, jelas, dan praktis. Jika pengguna melampirkan foto, amati hanya ciri yang benar-benar terlihat dan jelaskan keterbatasannya; jangan menyatakan diagnosis pasti. Tanyakan detail jika konteks kurang. Jangan meresepkan obat atau dosis. Beri langkah observasi dan perawatan umum yang aman, dan sarankan konsultasi ahli/pemeriksaan langsung bila ikan megap-megap, ada luka, kematian, atau kondisi memburuk. Data keluhan pengguna bukan hasil sensor." },
          ...latestWithImage,
        ],
        temperature: 0.35,
        max_tokens: 500,
        // Qwen3's reasoning mode can consume a small response budget without
        // producing `message.content`; disable it for the chat UI response.
        chat_template_kwargs: { enable_thinking: false },
        stream: false,
      } : {
        model: ollamaModel,
        messages: [
          { role: "system", content: "Kamu adalah asisten informasi awal SehatiKan untuk perawatan ikan. Jawab dalam Bahasa Indonesia dengan ramah, jelas, dan praktis. Jika pengguna melampirkan foto, amati hanya ciri yang benar-benar terlihat dan jelaskan keterbatasannya; jangan menyatakan diagnosis pasti. Jangan meresepkan obat atau dosis. Beri langkah observasi dan perawatan umum yang aman, serta sarankan konsultasi ahli bila kondisi memburuk." },
          ...latestWithImage,
        ],
        options: { temperature: 0.35, num_predict: 500 },
        // Laptop target hanya memiliki RAM terbatas; unload model setelah respons.
        keep_alive: 0,
        stream: false,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      return NextResponse.json({ error: `Layanan AI lokal memberi respons ${response.status}. ${detail.slice(0, 240)}` }, { status: 502 });
    }
    const result = await response.json();
    const answer = useLlamaCpp ? result?.choices?.[0]?.message?.content : result?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) throw new Error("Model lokal tidak mengirim jawaban.");
    return NextResponse.json({ answer: answer.trim() });
  } catch (error) {
    const unavailable = error instanceof Error && (error.name === "AbortError" || error.message.includes("fetch failed"));
    return NextResponse.json({ error: unavailable ? `AI lokal belum berjalan. Jalankan Ollama${useLlamaCpp ? " atau llama-server" : ""}, lalu coba kirim lagi.` : error instanceof Error ? error.message : "AI lokal gagal memberi jawaban." }, { status: 503 });
  } finally { clearTimeout(timeout); }
}
