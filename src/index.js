import React from "react";
import ReactDOM from "react-dom";
import "./index.css";
import App from "./App";
import reportWebVitals from "./reportWebVitals";
import HealthDashboard from "./Components/Pages/Health/Health";
const isPrivate = window.location.pathname === "/ranjan-health-metrics";

ReactDOM.render(
  isPrivate ? <HealthDashboard /> : <App />,
  document.getElementById("root")
);


// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
