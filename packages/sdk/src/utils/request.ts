const post = async <Result>(
  url: string,
  body: unknown,
  options: { timeoutMs: number; keepalive?: boolean },
  readResponse: (response: Response) => Result | Promise<Result>,
): Promise<Result> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: options.keepalive ?? false,
      signal: controller.signal,
    });

    return await readResponse(response);
  } finally {
    clearTimeout(timer);
  }
};

export const request = { post };
