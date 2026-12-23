# Meta App Review

No Meta approval or partnership is claimed. Checked against Meta's documentation in December 2026.

| How numbers are connected | Approval |
|---|---|
| Client's own Meta app | Not needed. The client uses the API for their own business |
| Your Meta app, number in your own business's WhatsApp account | Not needed |
| Your Meta app, WhatsApp account owned by a client's business | **Advanced access** to `whatsapp_business_management` and `whatsapp_business_messaging`, through App Review. Without it Meta returns error 200 |
| One-click onboarding (Embedded Signup) | Advanced access as above. Not built |

See Meta's pages on [app review](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/app-review.md) and [becoming a Tech Provider](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers).

To prepare: business verification, a privacy policy and data deletion page on your domain, a written explanation and a screen recording for each permission, and a test login for the reviewer. Ask only for the two permissions above.
