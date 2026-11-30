<p align="center">
  <img src=".github/cover.jpg" alt="Sow2Track: sow breeding and care tracker" width="100%">
</p>

# Sow2Track

A sow breeding and care tracker for pig farm owners and their caretakers.

**Live website:** [https://sow2track.onrender.com](https://sow2track.onrender.com)

<p>
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/Flutter-02569B?style=for-the-badge&logo=flutter&logoColor=white" alt="Flutter">
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Express.js-444444?style=for-the-badge&logo=express&logoColor=white" alt="Express.js">
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=111111" alt="Firebase">
</p>

## About

This is our capstone project at Manuel S. Enverga University Foundation.

We noticed that many small pig farms still keep track of their sows using notebooks and memory. A sow is pregnant for about 114 days, and there are checks, vaccines, and care that need to happen on the right day. When a date is missed, the farm can lose piglets and money.

So we built Sow2Track. It follows each sow through her whole cycle: breeding, pregnancy check, gestation, farrowing, and weaning. Once a breeding is recorded, the system counts the days for you. It shows when the pregnancy check is due, how many days are left before farrowing, and when the piglets can be weaned. It also plans the health checks, vaccines, and medicine she needs at each stage.

Sow2Track has two kinds of users. The **farm owner** manages everything on the website: the sows and boars, the pens, the caretakers, and the reports. The **caretakers** use the Android app to see their tasks for the day and record the work they have done. Because both sides share the same data, the owner always knows what has been done and what is still waiting, even when they are not at the farm.

Each day, the dashboard shows what needs attention first, starting with the tasks that are already late. The app also sends reminders to the phone and the browser, so important dates are not forgotten. An owner can manage more than one farm, and the app can be used in English or Filipino, since many caretakers are more comfortable in their own language.

If you want to try it without making an account, open the live website and click **Try the demo**. It opens a practice farm where you can explore every feature. Nothing you do in the demo is saved.

We're still improving Sow2Track, and we're proud of how far it has come.

## Features

- **Dashboard:** shows the tasks and sows that need attention today, with late items listed first.
- **Breeding and farrowing:** record a breeding, confirm the pregnancy, and follow the sow through farrowing and weaning. The app counts the days to the expected farrowing date.
- **Sows and boars:** register and manage the herd, grouped by pen.
- **Calendar:** see what is due on each date.
- **Tasks:** give work to caretakers and track when it is done.
- **Health assessment:** check the condition of each sow, record the action taken, and plan the next check.
- **Vaccination and care:** plan vaccines and medicine for each stage.
- **Caretakers:** invite caretakers and manage the farm team.
- **Sow analytics:** see how each sow performs over time.
- **Notifications:** get reminders on the phone and in the browser.
- **Multiple farms and two languages:** switch between farms, and use the app in English or Filipino.
- **Demo farm:** try the website on a practice farm without making an account. Nothing in the demo is saved.

## Tech Stack

| Part | Tools |
|---|---|
| Website (farm owner) | React, TypeScript, Vite, Tailwind CSS |
| Android app (owner and caretaker) | Flutter, Dart |
| Backend API | Node.js, Express.js |
| Database | PostgreSQL (Neon) |
| Login and notifications | Firebase Authentication, Firebase Cloud Messaging |

## Project Structure

| Folder | Contents |
|---|---|
| `backend/` | Express API: routes, controllers, notification jobs, and database scripts |
| `web/` | Website for the farm owner |
| `mobile/` | Flutter app for the owner and caretakers |
| `docs/` | Images and test cases |
