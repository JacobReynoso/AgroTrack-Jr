#!/bin/bash
# AgroTrack - despliegue del backend: DynamoDB + 3 funciones Lambda + API Gateway (HTTP API)
# Uso: ALLOWED_ORIGINS="https://<dominio-del-frontend>,http://localhost:5173" ./backend/scripts/deploy_backend.sh
set -euo pipefail
export AWS_DEFAULT_REGION=${AWS_REGION:-us-east-2}
P=agrotrack
ALLOWED_ORIGINS=${ALLOWED_ORIGINS:-http://localhost:5173}
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGION=$AWS_DEFAULT_REGION
cd "$(dirname "$0")/.."   # carpeta backend/

echo "== 1. Tablas DynamoDB (bajo demanda) =="
create_table () { # nombre pk [sk]
  local attrs="AttributeName=$2,AttributeType=S" keys="AttributeName=$2,KeyType=HASH"
  if [ -n "${3:-}" ]; then attrs="$attrs AttributeName=$3,AttributeType=S"; keys="$keys AttributeName=$3,KeyType=RANGE"; fi
  aws dynamodb create-table --table-name "$1" --billing-mode PAY_PER_REQUEST \
    --attribute-definitions $attrs --key-schema $keys --query TableDescription.TableName --output text
}
create_table $P-devices device_id
create_table $P-shipments shipment_id
create_table $P-telemetry shipment_id ts
create_table $P-alerts shipment_id alert_id
for t in devices shipments telemetry alerts; do aws dynamodb wait table-exists --table-name $P-$t; done

echo "== 2. Roles IAM con permisos mínimos =="
TRUST='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
ARN="arn:aws:dynamodb:$REGION:$ACCOUNT:table/$P"
declare -A POLICY
POLICY[ingest-telemetry]='{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["dynamodb:GetItem"],"Resource":["'$ARN'-shipments"]},
 {"Effect":"Allow","Action":["dynamodb:GetItem","dynamodb:UpdateItem"],"Resource":["'$ARN'-devices"]},
 {"Effect":"Allow","Action":["dynamodb:PutItem"],"Resource":["'$ARN'-telemetry"]},
 {"Effect":"Allow","Action":["dynamodb:Query","dynamodb:PutItem","dynamodb:UpdateItem"],"Resource":["'$ARN'-alerts"]}]}'
POLICY[get-shipments]='{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["dynamodb:GetItem","dynamodb:Scan","dynamodb:PutItem","dynamodb:UpdateItem"],"Resource":["'$ARN'-shipments"]},
 {"Effect":"Allow","Action":["dynamodb:GetItem","dynamodb:Scan"],"Resource":["'$ARN'-devices"]},
 {"Effect":"Allow","Action":["dynamodb:Scan"],"Resource":["'$ARN'-alerts"]}]}'
POLICY[get-telemetry]='{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["dynamodb:Query"],"Resource":["'$ARN'-telemetry"]}]}'
for fn in ingest-telemetry get-shipments get-telemetry; do
  aws iam create-role --role-name $P-$fn-role --assume-role-policy-document "$TRUST" --query Role.Arn --output text
  aws iam attach-role-policy --role-name $P-$fn-role --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
  aws iam put-role-policy --role-name $P-$fn-role --policy-name dynamodb-$fn --policy-document "${POLICY[$fn]}"
done
echo "Esperando propagación de los roles..."; sleep 15

echo "== 3. Funciones Lambda (Python 3.12) =="
ENV='{"Variables":{"DEVICES_TABLE":"'$P'-devices","SHIPMENTS_TABLE":"'$P'-shipments","TELEMETRY_TABLE":"'$P'-telemetry","ALERTS_TABLE":"'$P'-alerts","ALLOWED_ORIGINS":"'$ALLOWED_ORIGINS'"}}'
for dir in ingest_telemetry get_shipments get_telemetry; do
  fn=${dir//_/-}
  (cd lambdas/$dir && zip -q -j /tmp/$dir.zip lambda_function.py)
  aws lambda create-function --function-name $P-$fn --runtime python3.12 --handler lambda_function.lambda_handler \
    --role arn:aws:iam::$ACCOUNT:role/$P-$fn-role --zip-file fileb:///tmp/$dir.zip --timeout 15 --memory-size 256 \
    --environment "$ENV" --query '[FunctionName,Runtime]' --output text
  aws lambda wait function-active-v2 --function-name $P-$fn
done

echo "== 4. API Gateway (HTTP API) con CORS =="
API_ID=$(aws apigatewayv2 create-api --name $P-api --protocol-type HTTP \
  --cors-configuration '{"AllowOrigins":["'${ALLOWED_ORIGINS//,/\",\"}'"],"AllowMethods":["GET","POST","PATCH","OPTIONS"],"AllowHeaders":["content-type"],"MaxAge":3600}' \
  --query ApiId --output text)
declare -A INT
for fn in ingest-telemetry get-shipments get-telemetry; do
  INT[$fn]=$(aws apigatewayv2 create-integration --api-id $API_ID --integration-type AWS_PROXY --payload-format-version 2.0 \
    --integration-uri arn:aws:lambda:$REGION:$ACCOUNT:function:$P-$fn --query IntegrationId --output text)
  aws lambda add-permission --function-name $P-$fn --statement-id apigw-invoke --action lambda:InvokeFunction \
    --principal apigateway.amazonaws.com --source-arn "arn:aws:execute-api:$REGION:$ACCOUNT:$API_ID/*/*" >/dev/null
done
route () { aws apigatewayv2 create-route --api-id $API_ID --route-key "$1" --target integrations/${INT[$2]} --query RouteKey --output text; }
route "POST /telemetry" ingest-telemetry
for rk in "GET /shipments" "POST /shipments" "GET /shipments/{id}" "PATCH /shipments/{id}/status" "GET /devices" "GET /alerts"; do
  route "$rk" get-shipments
done
route "GET /shipments/{id}/latest" get-telemetry
route "GET /shipments/{id}/telemetry" get-telemetry
aws apigatewayv2 create-stage --api-id $API_ID --stage-name prod --auto-deploy --query StageName --output text

API_URL="https://$API_ID.execute-api.$REGION.amazonaws.com/prod"
echo "$API_URL" > api_url.txt
echo "API desplegada: $API_URL"
