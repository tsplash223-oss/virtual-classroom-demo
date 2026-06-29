# Green Light Virtual Classroom Demo Frontend

Demo version for portfolio showcase. No real student data.

Copy `.env.example` to `.env` for local development. Set `VITE_APP_URL` to the
public frontend origin in deployment.

The application supports student entry links at `/class/:classId`. Configure the
production web host with an SPA fallback that rewrites this route to
`/index.html`; the app will require login and then return the user to the class.

JaaS meeting links stay inside the embedded classroom and must not be used as
student-facing links.

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
