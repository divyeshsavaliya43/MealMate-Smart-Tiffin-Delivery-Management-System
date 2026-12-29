from ml.demand_forecast import run_demand_forecast
from ml.churn_predictor import run_churn_prediction

print("=== DEMAND FORECAST ===")
f = run_demand_forecast()
info = f["model_info"]
print("Status:", info["status"])
print("Training days:", info["training_days"])
print("Total orders:", info["total_orders"])
print("Confidence:", info["confidence"])
print("RMSE:", info["rmse"])
print("Predicting for:", info["predicting_for"])
print("Predictions:")
for p in f["predictions"]:
    print(" ", p["group_name"], "->", p["predicted_orders"], "tiffins (hist_avg", p["historical_avg"], ")")

print()
print("=== CHURN PREDICTION ===")
c = run_churn_prediction()
ci = c["model_info"]
print("Status:", ci["status"])
print("Total customers:", ci["total_customers"])
print("High risk:", ci["high_risk_count"])
print("Medium risk:", ci["medium_risk_count"])
print("Customers:")
for cust in c["customers"][:5]:
    print(" ", cust["username"], cust["risk_tier"], round(cust["risk_score"],2),
          "days_since=", cust["days_since_last_order"],
          "cancel=", cust["cancel_rate"],
          "orders=", cust["total_orders"])
