# Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

The page will reload if you make edits.\
You will also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: this is a one-way operation. Once you `eject`, you can’t go back!**

If you aren’t satisfied with the build tool and configuration choices, you can `eject` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (webpack, Babel, ESLint, etc) right into your project so you have full control over them. All of the commands except `eject` will still work, but they will point to the copied scripts so you can tweak them. At this point you’re on your own.

You don’t have to ever use `eject`. The curated feature set is suitable for small and middle deployments, and you shouldn’t feel obligated to use this feature. However we understand that this tool wouldn’t be useful if you couldn’t customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).

### Code Splitting

This section has moved here: [https://facebook.github.io/create-react-app/docs/code-splitting](https://facebook.github.io/create-react-app/docs/code-splitting)

### Analyzing the Bundle Size

This section has moved here: [https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size](https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size)

### Making a Progressive Web App

This section has moved here: [https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app](https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app)

### Advanced Configuration

This section has moved here: [https://facebook.github.io/create-react-app/docs/advanced-configuration](https://facebook.github.io/create-react-app/docs/advanced-configuration)

### Deployment

This section has moved here: [https://facebook.github.io/create-react-app/docs/deployment](https://facebook.github.io/create-react-app/docs/deployment)

### `npm run build` fails to minify

This section has moved here: [https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify](https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify)

## Private health MCP server

The Vercel function at `/api/ranjan-health-mcp` exposes one read-only MCP tool,
`get_health_metrics`. It returns daily Google Health measurements for up to the
last 14 days by calling the existing protected `/api/ranjan-health-metrics`
endpoint. It does not call an AI model or require an OpenAI API key.

The MCP endpoint uses the same `HEALTH_ACCESS_KEY` configured for the existing
health dashboard. Keep that value in Vercel and in the MCP client’s secret
configuration; do not put it in source control. If Vercel cannot supply its
own deployment URL at runtime, set `HEALTH_API_BASE_URL` to the deployed HTTPS
origin for this project.

### Connect from Codex

Set `RANJAN_HEALTH_ACCESS_KEY` in the environment where Codex runs to the same
value as Vercel’s `HEALTH_ACCESS_KEY`, then add this to `~/.codex/config.toml`:

```toml
[mcp_servers.ranjan_health]
url = "https://portfolio-liard-iota.vercel.app/api/ranjan-health-mcp"
bearer_token_env_var = "RANJAN_HEALTH_ACCESS_KEY"
```

Restart Codex and check that `get_health_metrics` is available. The MCP
endpoint can also be used by other Streamable HTTP clients that support a
Bearer token.

ChatGPT’s custom MCP connections currently require an eligible Business or
Enterprise/Edu workspace. Its supported authentication options depend on the
connection flow; this endpoint expects a fixed Bearer token, so use it with
Codex unless your ChatGPT connection setup explicitly supports API-key/Bearer
authentication. A ChatGPT connection that requires OAuth would need an OAuth
authorization layer in front of this endpoint.

The tool exposes activity, sleep, heart-rate, and available recovery metrics.
It does not report food intake, so it cannot tell whether calories or protein
consumed are adequate. Personal nutrition targets also need inputs such as
bodyweight, goals, and dietary preferences. Calories from the provider are
energy burned, not calories eaten.

The private dashboard also includes a small local question panel for common
activity, sleep, recovery, and food-data questions. It uses fixed rules against
the metrics already loaded in the browser. It does not send questions or
metrics to an AI model, and it cannot handle open-ended conversation. For
general Indian meal guidance it links to ICMR–NIN's Dietary Guidelines.
