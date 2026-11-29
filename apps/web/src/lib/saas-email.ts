interface WelcomeEmailInput {
  to: string;
  ownerName: string;
  publicationName: string;
  slug: string;
  portalUrl: string;
  adminUrl: string;
  tempPassword: string;
  loginCode: string;
  invoiceNumber: string;
}

/**
 * Sends a branded onboarding email with portal URLs and temporary admin credentials.
 * Uses Resend HTTP API when RESEND_API_KEY is configured, or optional WELCOME_EMAIL_WEBHOOK_URL.
 * Fails soft (returns false) so registration never breaks if email env vars are unset.
 */
export async function sendPublisherWelcomeEmail(input: WelcomeEmailInput): Promise<{
  sent: boolean;
  provider: "resend" | "webhook" | "none";
}> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.EMAIL_FROM?.trim() || "NewsLinks <noreply@newslinks.in>";

  const subject = `Welcome to NewsLinks — ${input.publicationName} is Live!`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
      <div style="background: #C41E3A; color: #ffffff; padding: 20px 24px; border-radius: 10px 10px 0 0;">
        <h1 style="margin: 0; font-size: 20px;">NewsLinks.in — Portal Activated</h1>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 10px 10px;">
        <p style="margin-top: 0;">Hi ${input.ownerName},</p>
        <p>Your digital news portal <strong>${input.publicationName}</strong> is now live on a 14-day free trial.</p>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
          <p style="margin: 0 0 8px;"><strong>Public News Website:</strong> <a href="${input.portalUrl}">${input.portalUrl}</a></p>
          <p style="margin: 0 0 8px;"><strong>Admin CMS Login:</strong> <a href="${input.adminUrl}">${input.adminUrl}</a></p>
          <p style="margin: 0 0 8px;"><strong>Admin Email:</strong> <code>${input.to}</code></p>
          <p style="margin: 0 0 8px;"><strong>Temporary Password:</strong> <code>${input.tempPassword}</code></p>
          <p style="margin: 0;"><strong>Staff Login Code:</strong> <code>${input.loginCode}</code></p>
        </div>

        <p style="font-size: 13px; color: #475569;">
          You will be prompted to set a new password on your first sign-in. Trial Invoice: <strong>${input.invoiceNumber}</strong>.
        </p>
        <p style="margin-bottom: 0; font-size: 13px; color: #64748b;">
          Need help connecting your custom domain? Reply to this email or contact support@newslinks.in.
        </p>
      </div>
    </div>
  `;

  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [input.to],
          subject,
          html,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        return { sent: true, provider: "resend" };
      }
      const errText = await res.text().catch(() => "");
      console.warn("[Welcome Email] Resend API error:", res.status, errText.slice(0, 200));
    } catch (err: any) {
      console.warn("[Welcome Email] Resend request failed:", err?.message);
    }
  }

  const webhookUrl = process.env.WELCOME_EMAIL_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, subject, html }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        return { sent: true, provider: "webhook" };
      }
    } catch (err: any) {
      console.warn("[Welcome Email] Webhook failed:", err?.message);
    }
  }

  return { sent: false, provider: "none" };
}
