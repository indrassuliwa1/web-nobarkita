# PROJECT: NobarKita — Complete UI/UX Redesign

Act as a Senior UI/UX Designer and Frontend Engineer.

Your task is to completely redesign the existing **NobarKita** web application into a beautiful, cozy, anime-inspired Japanese countryside experience.

I have provided two visual references:
1. The existing NobarKita website screenshot — this represents the current application and its existing functionality.
2. The anime-style Japanese game UI screenshot — this is the primary visual direction and design inspiration.

**IMPORTANT: Do not simply recolor the existing website. Completely rethink its visual presentation while preserving all existing application functionality.**

---

## 1. DESIGN DIRECTION

Create a visual experience inspired by cozy Japanese anime games, illustrated travel journals, and relaxing countryside environments.

The overall aesthetic should feel:
- Cozy, peaceful, warm, and nostalgic.
- Anime-inspired with hand-painted illustrations.
- Japanese countryside / rural village atmosphere.
- Soft pastel colors with beautiful blue skies and natural green landscapes.
- Similar to a polished Japanese simulation or adventure game interface.

Avoid:
- Generic SaaS dashboard aesthetics.
- Dark futuristic interfaces.
- Excessive glassmorphism.
- Purple and neon gradients.
- Generic AI-generated landing page layouts.
- Excessive rounded cards that make everything look like a standard dashboard.

The result should feel like entering a small illustrated world rather than opening a conventional website.

## 2. COLOR PALETTE

Use a consistent pastel color system:

- Sky Blue: #A9D5F0
- Light Blue: #D9EFFB
- Cream: #FFF7E8
- Warm White: #FFFCF5
- Soft Green: #B9D6B0
- Forest Green: #739C80
- Warm Brown: #B68D65
- Dark Text: #435365
- Muted Text: #8394A1

Use blue as the primary color, cream as the surface color, and green as the secondary accent.

Use subtle gradients only when they support the illustrated atmosphere.

## 3. LANDING PAGE STRUCTURE

Redesign the NobarKita landing page into an illustrated interactive world.

### A. Header / Navigation

Create a compact illustrated navigation bar.

Elements:
- NobarKita logo.
- Home.
- Explore Rooms.
- How It Works.
- About.
- A small profile or character icon.

Design:
- Cream or translucent light-blue background.
- Subtle decorative borders.
- Friendly typography.
- Small illustrated icons.
- Avoid a conventional corporate navbar.

### B. Hero Section — Welcome to NobarKita

This should be the visual centerpiece.

Create a large illustrated Japanese countryside landscape featuring:
- Blue sky.
- Soft clouds.
- Green hills.
- Small Japanese houses.
- Trees and flowers.
- A small village cinema or cozy viewing hut.
- A beautiful anime-inspired atmosphere.

Main headline:

"Every Movie Feels Better Together."

Supporting text:

"Nonton film bareng teman, kapan saja dan di mana saja. Cukup buat room, bagikan kode, dan nikmati pengalaman menonton bersama."

Primary CTA:
"Mulai Nobar"

Secondary CTA:
"Jelajahi Room"

The main character or mascot can appear on the right side, holding a movie notebook or sitting near a small countryside cinema.

Make the hero visually rich, not just a text block with a background gradient.

### C. Main Interaction Section — Village Cinema

This section translates the original NobarKita functionality into the illustrated game UI.

Create two main interactive areas.

**1. Create a New Room**

Visual concept: A cozy Japanese movie shop or ticket booth with a blue-and-white striped awning.

Include:
- A friendly illustrated shopkeeper or mascot.
- Section title: "Buat Sesi Nobar"
- Nickname input field.
- Button: "Buat Room Baru"
- Short description explaining that users can create a room and invite friends.

**2. Join Existing Room**

Visual concept: A small illustrated train station or information booth.

Include:
- Room code input.
- Button: "Gabung Room"
- Supporting text: "Punya kode undangan? Masukkan di sini."

The two sections should look like illustrated destinations inside one world, not generic form cards.

Preserve the existing create-room and join-room functionality.

### D. Explore / Featured Rooms

Create a section inspired by the location cards in the reference game UI.

Display rooms as illustrated destination cards.

Each card should include:
- Room name.
- Host nickname.
- Number of participants.
- Room status.
- A small illustrated thumbnail.
- Join action when applicable.

Use different illustrated destinations, such as:
- Cozy Cinema.
- Sakura Garden.
- Mountain Cabin.
- Riverside Movie Night.
- Night Train Cinema.

Do not invent fake live room data. Use existing Firebase data if available. If no rooms exist, provide a beautiful empty state.

### E. How It Works

Present the application's three main steps as illustrated game quest cards:

1. Create a Room — Create your private movie session.
2. Invite Friends — Share the room link or room code.
3. Watch Together — Enjoy synchronized playback and chat.

Use small illustrations, decorative labels, and pastel cards.

### F. Footer

Create a minimal footer with:
- NobarKita logo.
- Short description.
- Navigation links.
- Copyright information.

Use a soft sky-blue or cream background.

---

## 4. ILLUSTRATION & GRAPHIC STYLE

Illustrations are extremely important.

Use a consistent visual language:
- Anime-inspired Japanese countryside.
- Hand-painted backgrounds.
- Soft outlines.
- Pastel shading.
- Cute but mature character illustrations.
- Decorative plants, flowers, clouds, and small buildings.

Prefer actual image assets or custom SVG illustrations over emoji.

If illustrations are unavailable:
- Create layered CSS illustrations.
- Use inline SVG for decorative elements.
- Use CSS shapes for simple environmental details.

Do not use random unrelated stock photos.

Keep illustrations consistent in art direction, lighting, color palette, and proportions.

## 5. UI COMPONENT DESIGN

Buttons:
- Soft blue backgrounds.
- Subtle borders.
- Gentle hover transitions.
- Slightly playful game-inspired appearance.

Input fields:
- Cream or white surfaces.
- Thin blue borders.
- Clear focus states.
- Comfortable padding.

Cards:
- Light pastel backgrounds.
- Subtle shadows.
- Decorative borders.
- Small illustrated details.
- Consistent spacing.

Typography:
- Use a friendly rounded sans-serif.
- Suggested fonts: Nunito, Quicksand, or Noto Sans.
- Use clear hierarchy between headings, descriptions, and labels.

## 6. ANIMATIONS & MICROINTERACTIONS

Use GSAP if it is already installed.

Implement subtle animations:
- Clouds slowly floating.
- Small flowers or leaves gently moving.
- Hero elements entering with soft fade and slide animations.
- Buttons with gentle hover effects.
- Cards slightly lifting on hover.
- Smooth scrolling between sections.
- Subtle parallax on the countryside background.

Animations should feel relaxing, not distracting.

Respect prefers-reduced-motion.

Do not introduce heavy animation libraries if they are not necessary.

## 7. RESPONSIVE DESIGN

Desktop:
- Large illustrated hero.
- Rich environmental details.
- Balanced content layout.
- Comfortable whitespace.

Tablet:
- Adjust illustration positioning.
- Stack interactive sections when necessary.

Mobile:
- Fully responsive.
- Hero illustration must remain visually appealing.
- Forms must be easy to use.
- Navigation should collapse appropriately.
- No horizontal overflow.

## 8. TECHNICAL CONSTRAINTS — VERY IMPORTANT

Before changing anything, inspect the existing project structure and understand how the application works.

The current project uses:
- Vite.
- TypeScript.
- Tailwind CSS.
- GSAP.
- Firebase.

Preserve the existing technology stack.

**Do not break or remove any existing functionality.**

In particular, preserve:
- Firebase integration.
- Room creation.
- Room joining.
- Room code generation.
- Invitation links and URL parameters.
- Nickname handling.
- Existing navigation and routing.
- Existing room synchronization.
- Existing chat functionality.
- Synchronized playback state.

Important application behavior:
- Video files remain on each user's local device.
- The application synchronizes playback state, timestamps, and chat.
- Do not introduce video uploads or server-side video hosting.

Do not replace existing working logic with mock functionality.

Do not rewrite Firebase configuration unnecessarily.

Do not remove existing dependencies unless there is a clear reason.

Reuse existing components and utilities wherever practical.

## 9. IMPLEMENTATION PROCESS

Follow these steps:

1. Inspect the entire project structure.
2. Identify the current landing page components.
3. Understand the existing Firebase and room creation/joining logic.
4. Identify which components can be reused.
5. Plan the redesign.
6. Implement the new design directly in the existing project.
7. Test the application with the existing development environment.
8. Check the browser console for errors.
9. Verify that creating and joining rooms still works.
10. Check desktop and mobile layouts.

Do not stop after producing a design proposal. Actually implement the redesign.

Do not delete working features just to make the redesign easier.

## 10. FINAL DESIGN QUALITY

The final result should look like a professionally designed anime-inspired Japanese game website.

The visual reference is the primary inspiration, particularly:
- The blue-and-white striped shop awning.
- Illustrated shop interfaces.
- Illustrated village maps.
- Pastel quest and destination cards.
- Cute anime character illustrations.
- Soft sky-blue backgrounds.
- Decorative game UI elements.

However, adapt these visual elements naturally to NobarKita's movie-watching purpose.

**The goal is to make NobarKita feel like a cozy little world where friends meet to watch movies together.**

Prioritize visual quality, consistency, usability, and preserving the existing functionality.