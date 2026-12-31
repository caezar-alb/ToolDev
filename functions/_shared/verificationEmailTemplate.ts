function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] || character;
  });
}

export function renderVerificationEmailHtml(displayName: string, actionUrl: string): string {
  const safeName = escapeHtml(displayName.trim());
  const greeting = safeName ? "Olá, " + safeName + "!" : "Olá!";
  const safeActionUrl = escapeHtml(actionUrl);

  return [
    '<!doctype html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light">',
    '<meta name="supported-color-schemes" content="light">',
    '<title>Confirme seu e-mail | Temperdev</title>',
    '</head>',
    '<body style="margin:0;padding:0;background-color:#eef2ef;font-family:Arial,Helvetica,sans-serif;color:#17231b;">',
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Confirme seu endereço de e-mail para ativar sua conta no Temperdev.</div>',
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eef2ef;padding:36px 12px;">',
    '<tr><td align="center">',
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #dce5de;border-radius:18px;overflow:hidden;">',
    '<tr><td style="background-color:#101b14;padding:30px 34px;">',
    '<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>',
    '<td width="42" height="42" align="center" valign="middle" style="width:42px;height:42px;border-radius:11px;background-color:#174b2d;color:#79e0a0;font-size:23px;font-weight:700;">T</td>',
    '<td style="padding-left:12px;color:#ffffff;font-size:20px;font-weight:700;letter-spacing:1.8px;">TEMPERDEV</td>',
    '</tr></table>',
    '<p style="margin:13px 0 0;color:#a7b8ab;font-size:11px;letter-spacing:2px;text-transform:uppercase;">Development workspace</p>',
    '</td></tr>',
    '<tr><td style="padding:38px 34px 30px;">',
    '<p style="margin:0 0 12px;color:#16834a;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;">Confirmação de conta</p>',
    '<h1 style="margin:0 0 18px;color:#132219;font-size:28px;line-height:1.25;font-weight:700;">Sua jornada começa aqui.</h1>',
    '<p style="margin:0 0 15px;color:#233329;font-size:16px;line-height:1.6;">' + greeting + '</p>',
    '<p style="margin:0 0 27px;color:#536259;font-size:15px;line-height:1.75;">Recebemos seu cadastro no Temperdev. Para proteger sua conta e liberar o acesso às ferramentas, confirme que este endereço de e-mail pertence a você.</p>',
    '<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 25px;"><tr><td align="center" bgcolor="#16834a" style="border-radius:10px;">',
    '<a href="' + safeActionUrl + '" target="_blank" style="display:inline-block;padding:16px 27px;border:1px solid #16834a;border-radius:10px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;letter-spacing:.4px;">CONFIRMAR MEU E-MAIL</a>',
    '</td></tr></table>',
    '<p style="margin:0 0 8px;color:#77847b;font-size:12px;line-height:1.6;">Se o botão não funcionar, copie e cole este endereço no navegador:</p>',
    '<p style="margin:0 0 27px;overflow-wrap:anywhere;word-break:break-word;font-size:12px;line-height:1.7;"><a href="' + safeActionUrl + '" style="color:#16834a;text-decoration:underline;">' + safeActionUrl + '</a></p>',
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f7f4;border:1px solid #e2ebe4;border-radius:10px;"><tr><td style="padding:15px 17px;color:#5c6b60;font-size:12px;line-height:1.65;">Por segurança, não compartilhe este link. Se você não criou uma conta no Temperdev, pode ignorar esta mensagem.</td></tr></table>',
    '</td></tr>',
    '<tr><td align="center" style="padding:21px 28px;background-color:#f7f9f7;border-top:1px solid #e7ede8;">',
    '<p style="margin:0 0 6px;color:#536259;font-size:12px;font-weight:700;">Temperdev</p>',
    '<p style="margin:0;color:#89958c;font-size:11px;line-height:1.6;">Ferramentas e recursos para criar melhor.<br><a href="https://temperdevworks.com" style="color:#16834a;text-decoration:none;">temperdevworks.com</a></p>',
    '</td></tr>',
    '</table>',
    '<p style="margin:18px 0 0;color:#8b978e;font-size:10px;line-height:1.6;">Esta é uma mensagem automática. Não responda a este e-mail.</p>',
    '</td></tr>',
    '</table>',
    '</body>',
    '</html>',
  ].join("");
}

export function renderVerificationEmailText(displayName: string, actionUrl: string): string {
  const greeting = displayName.trim() ? "Olá, " + displayName.trim() + "!" : "Olá!";

  return [
    greeting,
    "",
    "Recebemos seu cadastro no Temperdev.",
    "Para proteger sua conta e liberar o acesso às ferramentas, confirme seu endereço de e-mail acessando o link abaixo:",
    "",
    actionUrl,
    "",
    "Por segurança, não compartilhe este link. Se você não criou uma conta no Temperdev, ignore esta mensagem.",
    "",
    "Temperdev",
    "https://temperdevworks.com",
    "",
    "Esta é uma mensagem automática. Não responda a este e-mail.",
  ].join("\n");
}
