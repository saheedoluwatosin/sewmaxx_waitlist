/**
 * Builds the full branded Sewmaxx email HTML.
 * @param {string} bodyText              - The message body (pre-wrap safe)
 * @param {string|null} flyerUrl         - Cloudinary https:// URL for the flyer image (or null)
 * @param {string|null} trackingPixelUrl - Full URL to 1x1 tracking pixel endpoint
 */
function buildEmail(bodyText, flyerUrl = null, trackingPixelUrl = null) {
  const flyerBlock = flyerUrl
    ? `<tr>
         <td style="padding:0 36px 24px;">
           <div style="border-radius:8px;overflow:hidden;border:1px solid #eee;">
             <img src="${flyerUrl}" alt="Sewmaxx Flyer" width="100%"
                  style="display:block;max-height:320px;object-fit:cover;width:100%;"/>
           </div>
         </td>
       </tr>`
    : '';

  const pixelBlock = trackingPixelUrl
    ? `<img src="${trackingPixelUrl}" width="1" height="1"
            style="display:block;width:1px;height:1px;opacity:0;" alt=""/>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>Sewmaxx</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f0;font-family:Georgia,serif;">

<table width="100%" cellpadding="0" cellspacing="0"
       style="background:#f5f5f0;padding:32px 16px;">
  <tr><td align="center">

  <table width="600" cellpadding="0" cellspacing="0"
         style="max-width:600px;width:100%;border-radius:10px;overflow:hidden;
                box-shadow:0 4px 32px rgba(0,0,0,0.13);border:1px solid #e0e0e0;">

    <!-- HEADER -->
    <tr>
      <td style="background:#0f0f0f;padding:26px 36px;border-bottom:4px solid #E8192C;">
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td>
              <span style="background:#E8192C;color:#ffffff;
                           font-family:Impact,'Arial Black',sans-serif;
                           font-size:20px;font-weight:900;letter-spacing:2px;
                           padding:5px 16px;border-radius:4px;
                           display:inline-block;">SEWMAXX</span>
            </td>
            <td align="right"
                style="color:#555555;font-size:11px;letter-spacing:1px;
                       text-transform:uppercase;font-family:sans-serif;
                       vertical-align:middle;">
              Official Communication
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- TEAL BANNER -->
    <tr>
      <td style="background:#00B4C8;padding:9px 36px;color:#ffffff;
                 font-size:11px;letter-spacing:2px;text-transform:uppercase;
                 font-family:sans-serif;">
        Connecting Tailors with Clients Across Africa
      </td>
    </tr>

    <!-- FLYER (optional — Cloudinary URL) -->
    ${flyerBlock}

    <!-- BODY -->
    <tr>
      <td style="background:#ffffff;padding:${flyerUrl ? '8px' : '36px'} 36px 32px;">
        <div style="font-size:15px;line-height:1.85;color:#333333;
                    white-space:pre-wrap;font-family:Georgia,serif;">
${bodyText}
        </div>
      </td>
    </tr>

    <!-- GRADIENT DIVIDER -->
    <tr>
      <td style="height:4px;
                 background:linear-gradient(90deg,#E8192C 0%,#00B4C8 100%);
                 font-size:0;line-height:0;">&nbsp;</td>
    </tr>

    <!-- FOOTER -->
    <tr>
      <td style="background:#0f0f0f;padding:24px 36px;
                 font-family:sans-serif;font-size:11px;
                 color:#555555;line-height:1.8;">
        <div style="color:#ffffff;font-weight:700;margin-bottom:5px;font-size:13px;">
          Sewmaxx
        </div>
        <div>The marketplace for independent tailors in Africa.</div>
        <div style="margin-top:4px;">
          📱 Telegram &amp; WhatsApp &nbsp;|&nbsp;
          🌍 Nigeria · Ghana · Any African Country
        </div>
        <div style="margin-top:14px;padding-top:12px;
                    border-top:1px solid #222222;font-size:10px;color:#444444;">
          You're receiving this because you joined the Sewmaxx waitlist.
        </div>
      </td>
    </tr>

  </table>

  <!-- Tracking pixel (unique per subscriber) -->
  <tr><td style="font-size:0;line-height:0;">${pixelBlock}</td></tr>

  </td></tr>
</table>

</body>
</html>`;
}

module.exports = { buildEmail };
