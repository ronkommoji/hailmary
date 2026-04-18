const DEFAULT_BASE = "https://api.sendblue.com";

export type SendblueInboundMessage = {
  accountEmail?: string;
  content?: string;
  is_outbound?: boolean;
  status?: string;
  message_handle?: string;
  from_number?: string;
  number?: string;
  to_number?: string;
  sendblue_number?: string | null;
  media_url?: string;
  message_type?: string;
  group_id?: string;
  service?: string;
};

function getBaseUrl(): string {
  return (process.env.SENDBLUE_API_BASE_URL ?? DEFAULT_BASE).replace(/\/$/, "");
}

function getAuthHeaders(): Record<string, string> {
  const id = process.env.SENDBLUE_API_KEY_ID;
  const secret = process.env.SENDBLUE_API_SECRET_KEY;
  if (!id || !secret) {
    throw new Error("Missing SENDBLUE_API_KEY_ID or SENDBLUE_API_SECRET_KEY");
  }
  return {
    "sb-api-key-id": id,
    "sb-api-secret-key": secret,
    "Content-Type": "application/json",
  };
}

/** POST https://api.sendblue.com/api/send-message */
export async function sendblueSendMessage(params: {
  number: string;
  from_number: string;
  content: string;
  status_callback?: string;
}): Promise<unknown> {
  const url = `${getBaseUrl()}/api/send-message`;
  const res = await fetch(url, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({
      number: params.number,
      from_number: params.from_number,
      content: params.content,
      ...(params.status_callback ? { status_callback: params.status_callback } : {}),
    }),
  });
  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    throw new Error(
      `Sendblue send failed: ${res.status} ${typeof body === "string" ? body : JSON.stringify(body)}`,
    );
  }
  return body;
}
