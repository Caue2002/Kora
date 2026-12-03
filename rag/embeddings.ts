// Geracao de embeddings via tier gratuito do Gemini
// Retorna null quando nao ha chave configurada; a busca hibrida cai para lexical

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

// Tenta embedar com uma chave; retorna null em qualquer falha (rede, HTTP, formato)
async function tentarEmbed(apiKey: string, modelo: string, textos: string[]): Promise<number[][] | null> {
  try {
    const res = await fetch(`${ENDPOINT}/${modelo}:batchEmbedContents?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // Embedding e rapido; timeout curto evita travar a request inteira
      signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({
        requests: textos.map((t) => ({
          model: `models/${modelo}`,
          content: { parts: [{ text: t }] },
          // dimensao alinhada a coluna embedding vector(1536) da migracao
          outputDimensionality: 1536,
        })),
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      embeddings?: Array<{ values?: number[] }>;
    };
    const vetores = json.embeddings?.map((e) => e.values ?? []);
    return vetores && vetores.length === textos.length ? vetores : null;
  } catch {
    return null;
  }
}

// Embedda um lote de textos usando gemini-embedding-001
// A dimensao do vetor deve bater com a coluna embedding da tabela conhecimento_chunks
// Fila de chaves: GEMINI_EMBEDDING_API_KEY (dedicada, cota propria por projeto GCP)
// primeiro, GEMINI_API_KEY como reserva — a cota free do Gemini e por projeto,
// entao chaves de projetos diferentes dobram a cota diaria de embeddings.
// Em falha de uma chave tenta a proxima; sem reserva configurada, comportamento
// identico ao anterior (null -> busca hibrida degrada para lexical).
export async function embedTexts(textos: string[]): Promise<number[][] | null> {
  const modelo = process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001';
  if (textos.length === 0) return null;

  const chaves = [process.env.GEMINI_EMBEDDING_API_KEY, process.env.GEMINI_API_KEY]
    .filter((k): k is string => Boolean(k));
  // dedup: mesma chave configurada nas duas envs nao deve ser tentada 2x
  const unicas = [...new Set(chaves)];
  if (unicas.length === 0) return null;

  for (const chave of unicas) {
    const vetores = await tentarEmbed(chave, modelo, textos);
    if (vetores) return vetores;
  }
  return null;
}
