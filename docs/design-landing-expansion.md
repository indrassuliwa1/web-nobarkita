# NobarKita — Landing Page Expansion & CSS Refresh Bug Fix

Act as a Senior Frontend Engineer and UI/UX Designer.

The current NobarKita landing page redesign is already implemented and visually looks good.

Your task is to improve the existing landing page by:
1. Adding several new sections below the existing content.
2. Fixing the CSS/style loading glitch that occasionally happens after refreshing the browser.

IMPORTANT:
This is an incremental improvement, NOT a complete redesign.

Preserve the current visual identity, layout, illustrations, colors, typography, and existing functionality.

---

# PART 1 — EXPAND THE LANDING PAGE

## Design Direction

Continue using the current visual language:

- Japanese countryside anime aesthetic.
- Cozy village atmosphere.
- Pastel sky-blue backgrounds.
- Cream-colored surfaces.
- Soft green accents.
- Hand-painted illustrations.
- Game-inspired UI components.
- Blue and white striped decorative awnings.
- Friendly rounded typography.

All new sections must look like they belong to the existing NobarKita website.

Avoid generic SaaS layouts.

Use different background colors and decorative illustrations to create visual separation between sections.

## SECTION 1 — Explore NobarKita

Create a visually attractive exploration section below the current hero.

Concept:
A Japanese countryside illustrated travel map.

Design elements:
- Large illustrated village map.
- Small houses and trees.
- A cozy cinema destination.
- A train station.
- A riverside location.
- Small decorative roads connecting destinations.

Add the heading:

"Jelajahi Dunia NobarKita"

Description:

"Setiap perjalanan punya cerita. Temukan cara baru untuk menikmati film bersama orang-orang terdekat."

Present three illustrated destinations:

1. Cozy Cinema
   Description: "Tempat berkumpul untuk menikmati film bersama."

2. Riverside Movie Night
   Description: "Nikmati suasana santai sambil menonton bersama."

3. Mountain Cabin
   Description: "Bioskop kecil dengan suasana pegunungan."

These are decorative destinations, NOT actual Firebase rooms.

Use attractive destination cards with subtle hover animations.

## SECTION 2 — How It Works

Create a section explaining how NobarKita works.

Heading:

"Semudah Itu Buat Nobar"

Description:

"Tiga langkah sederhana untuk mulai menonton bersama."

Display three illustrated steps:

01 — Buat Room
"Masukkan nama panggilanmu dan buat ruang nobar pribadi."

02 — Ajak Teman
"Bagikan kode room atau link undangan kepada temanmu."

03 — Mulai Menonton
"Host memutar film dari perangkatnya, sementara penonton ikut tersinkronisasi."

Design:
- Three horizontal cards on desktop.
- Vertical layout on mobile.
- Each card has a unique illustration.
- Use numbered badges inspired by Japanese game quest interfaces.
- Add subtle connecting decorative lines.

## SECTION 3 — NobarKita Features

Heading:

"Lebih dari Sekadar Menonton"

Description:

"Semua yang kamu butuhkan untuk menikmati film bersama."

Create four feature cards:

1. Synchronized Playback
   "Video, timestamp, play, dan pause tersinkronisasi secara real-time."

2. Live Chat
   "Ngobrol dan bagikan reaksi selama film berlangsung."

3. Subtitle Support
   "Nikmati film dengan subtitle yang tersedia di perangkatmu."

4. Private Room
   "Buat ruang pribadi dan bagikan undangan hanya kepada temanmu."

Design:
- Four cards in a responsive grid.
- Cute illustrated icons.
- Pastel backgrounds with subtle variations.
- Small decorative Japanese game UI elements.
- Gentle hover animations.

IMPORTANT:
Do not claim functionality that is not implemented in the existing application.

## SECTION 4 — Privacy & Technology

Create a dedicated section highlighting the unique local-video approach.

Heading:

"Film Tetap di Perangkatmu"

Description:

"NobarKita tidak mengharuskan kamu mengunggah file video ke server. Host memilih film dari perangkatnya sendiri, sedangkan NobarKita membantu menyinkronkan pengalaman menonton."

Include:
- A large illustration of a laptop showing a movie.
- Small connected-device illustrations.
- A privacy shield icon.
- A visual explanation of host and viewer synchronization.

Emphasize:
- No video upload required.
- Playback synchronization.
- Room-based invitations.
- Chat synchronization.

Do not make unsupported security or privacy claims.

## SECTION 5 — Final Call to Action

Create a beautiful final section with a Japanese countryside sunset atmosphere.

Heading:

"Film Lebih Seru Kalau Bareng."

Description:

"Yuk, ajak temanmu dan mulai cerita nobar kalian hari ini."

Primary button:
"Mulai Nobar Sekarang"

The button should smoothly scroll back to the existing room creation form.

Use:
- Soft sunset colors.
- Illustrated village background.
- Small anime-inspired decorative elements.
- A visually attractive composition.

## SECTION 6 — Footer

Create a clean footer consistent with the current design.

Include:
- NobarKita logo.
- Short brand description.
- Navigation links.
- Technology information: Vite, TypeScript, Firebase, WebRTC.
- Copyright.

Keep the footer simple and elegant.

---

# PART 2 — FIX THE REFRESH / CSS LOADING GLITCH

There is an existing issue:

Sometimes, when refreshing the browser, the page temporarily loses its styling or appears visually broken. After a moment, the styling returns and the page looks normal again.

Investigate the actual root cause before changing anything.

Inspect:

1. Global CSS imports.
2. Tailwind CSS configuration.
3. Vite configuration.
4. Component-level CSS imports.
5. Font loading behavior.
6. GSAP initialization and animation timing.
7. Conditional rendering that might temporarily hide or reset styled elements.
8. Any asynchronous loading logic affecting the initial page rendering.

Pay special attention to:
- CSS being loaded too late.
- Incorrect or duplicated stylesheet imports.
- Tailwind styles not being generated for certain components.
- FOUC (Flash of Unstyled Content).
- GSAP animations overriding initial element visibility.
- Elements appearing before their required assets or styles are ready.

## Expected Fix

The website must render with its correct styling immediately when:
- Opening the website for the first time.
- Refreshing the browser.
- Navigating between routes.
- Opening invitation links directly.
- Opening the website in a new tab.

Requirements:

1. Ensure global styles are imported at the application entry point.
2. Ensure Tailwind CSS is properly configured.
3. Avoid unnecessary dynamic CSS imports.
4. Ensure fonts use sensible fallback fonts.
5. Avoid GSAP animations that leave elements invisible while waiting for initialization.
6. Set appropriate initial CSS states for animated elements.
7. Avoid unnecessary loading screens.
8. Do not use arbitrary setTimeout hacks to hide the problem.
9. Preserve existing Firebase initialization and room logic.
10. Ensure direct route loading works correctly.

If the root cause is identified, fix it rather than applying cosmetic workarounds.

---

# PART 3 — RESPONSIVENESS & PERFORMANCE

Check:
- Desktop layout at 1440px.
- Laptop layout at 1366px.
- Tablet layout at 768px.
- Mobile layout at 390px.

Ensure:
- No horizontal overflow.
- Illustrations scale correctly.
- Cards maintain consistent spacing.
- No overlapping text or images.
- Smooth scrolling.
- Reasonable image sizes.
- No unnecessary animation loops.

Use lazy loading for below-the-fold images where appropriate.

Respect prefers-reduced-motion.

---

# PART 4 — STRICT PRESERVATION RULES

DO NOT:
- Redesign the existing hero from scratch.
- Remove the existing room creation form.
- Remove the existing room joining form.
- Change Firebase functionality.
- Change room code generation.
- Break invitation URLs.
- Remove chat or synchronized playback.
- Replace real data with mock data.
- Upload video files to a server.
- Introduce unnecessary dependencies.

The current landing page already has a good visual identity. Build upon it.

---

# PART 5 — TESTING & COMPLETION

After implementation:

1. Run the existing development server.
2. Check browser console errors.
3. Refresh the page multiple times.
4. Verify that CSS loads consistently.
5. Test direct access to invitation URLs.
6. Verify room creation and joining.
7. Check all new sections on desktop and mobile.
8. Verify that existing interactions still work.

Do not stop at providing recommendations.

Implement the changes directly in the existing project.

At the end, provide a short summary of:
- New sections implemented.
- CSS refresh bug root cause.
- The actual fix applied.
- Any remaining issues.