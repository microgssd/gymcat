# Custom-coded gym websites

Each gym's public website is its own small project (Next.js, React or plain HTML) with its own Vercel project. Gymcat shows it on that gym's domain. Visitors only ever see the gym's address.

On `steelyardfitness.in`:

| Address | Answered by |
|---|---|
| `/` and every page of the design | The custom website |
| `/login`, `/m/…`, `/pay/…` | Gymcat |
| `/api/rpc`, `/api/site`, `/api/media`, `/api/photo`, `/api/razorpay` | Gymcat |

## Add one
1. Unzip the design, put it in its own GitHub repo and import that in Vercel. It gets an address such as `steelyard-site.vercel.app`. Open it in a private window to check anyone can see it.
2. In Gymcat, open super admin > **Websites** > the gym. Paste that address under **Custom-coded website** and tap **Use this website**.
3. Connect the gym's own domain to the **Gymcat** Vercel project, never to the design's project, then tap **Switch on**.

A change can take 30 seconds to show. To update the design later, push to its repo. **Remove** brings back the built-in page.

## What the design needs
- A sign-in link to `/login`.
- No pages of its own at `/login`, `/m`, `/pay` or `/g`.
- For live plans, prices, phone number and hours, and an enquiry form that lands in the gym's **Enquiries**, copy `custom-site/gym.js` into it:

```jsx
'use client';
import { useEffect, useState } from 'react';
import { loadGym, sendEnquiry } from './gym.js';

const [site, setSite] = useState(null);
useEffect(() => { loadGym().then(setSite); }, []);
// site?.plans.map(p => …)     await sendEnquiry({ name, phone, note })
```

- No mention of your own name or company, including in the Vercel project name.

Only use code you trust. It runs on the gym's own address, where the owner and staff also sign in.
