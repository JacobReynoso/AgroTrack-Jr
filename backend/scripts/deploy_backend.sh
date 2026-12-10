#!/bin/bash
# AgroTrack - despliegue del backend serverless (se puede ejecutar de nuevo para actualizarlo):
# DynamoDB + S3 de comprobantes + 5 funciones Lambda + Amazon Cognito + API Gateway (HTTP API) con autorizador JWT.
# Uso: ALLOWED_ORIGINS="https://main.<app-id>.amplifyapp.com,http://localhost:5173" ./backend/scripts/deploy_backend.sh
set -euo pipefail
export AWS_DEFAULT_REGION=${AWS_REGION:-us-east-2}
export AWS_PAGER=""
P=agrotrack
REGION=$AWS_DEFAULT_REGION
ALLOWED_ORIGINS=${ALLOWED_ORIGINS:-http://localhost:5173}
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET=$P-receipts-$ACCOUNT
cd "$(dirname "$0")/.."   # carpeta backend/
quiet () { "$@" >/dev/null 2>&1; }

echo "== 1. Tablas DynamoDB (bajo demanda) y stream de envíos =="
create_table () { # nombre pk [sk]
  quiet aws dynamodb describe-table --table-name "$1" && { echo "$1 ya existe"; return; }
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
if [ "$(aws dynamodb describe-table --table-name $P-shipments --query 'Table.StreamSpecification.StreamEnabled' --output text)" != "True" ]; then
  aws dynamodb update-table --table-name $P-shipments --stream-specification StreamEnabled=true,StreamViewType=NEW_IMAGE \
    --query Table.LatestStreamArn --output text
  sleep 10
fi
STREAM_ARN=$(aws dynamodb describe-table --table-name $P-shipments --query Table.LatestStreamArn --output text)

echo "== 2. Bucket S3 privado para los comprobantes =="
if ! quiet aws s3api head-bucket --bucket $BUCKET; then
  aws s3api create-bucket --bucket $BUCKET --create-bucket-configuration LocationConstraint=$REGION --query Location --output text
fi
aws s3api put-public-access-block --bucket $BUCKET --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

echo "== 3. Roles IAM con permisos mínimos =="
TRUST='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
ARN="arn:aws:dynamodb:$REGION:$ACCOUNT:table/$P"
declare -A POLICY
POLICY[ingest-telemetry]='{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["dynamodb:GetItem"],"Resource":["'$ARN'-shipments"]},
 {"Effect":"Allow","Action":["dynamodb:GetItem","dynamodb:UpdateItem"],"Resource":["'$ARN'-devices"]},
 {"Effect":"Allow","Action":["dynamodb:PutItem"],"Resource":["'$ARN'-telemetry"]},
 {"Effect":"Allow","Action":["dynamodb:Query","dynamodb:PutItem","dynamodb:UpdateItem"],"Resource":["'$ARN'-alerts"]}]}'
POLICY[get-shipments]='{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["dynamodb:GetItem","dynamodb:Scan","dynamodb:PutItem","dynamodb:UpdateItem","dynamodb:DeleteItem"],"Resource":["'$ARN'-shipments"]},
 {"Effect":"Allow","Action":["dynamodb:GetItem","dynamodb:Scan"],"Resource":["'$ARN'-devices"]},
 {"Effect":"Allow","Action":["dynamodb:Scan"],"Resource":["'$ARN'-alerts"]},
 {"Effect":"Allow","Action":["s3:GetObject","s3:DeleteObject"],"Resource":["arn:aws:s3:::'$BUCKET'/comprobantes/*"]}]}'
POLICY[get-telemetry]='{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["dynamodb:Query"],"Resource":["'$ARN'-telemetry"]}]}'
POLICY[generate-receipt]='{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["dynamodb:UpdateItem"],"Resource":["'$ARN'-shipments"]},
 {"Effect":"Allow","Action":["dynamodb:DescribeStream","dynamodb:GetRecords","dynamodb:GetShardIterator","dynamodb:ListStreams"],"Resource":["'$ARN'-shipments/stream/*"]},
 {"Effect":"Allow","Action":["s3:PutObject"],"Resource":["arn:aws:s3:::'$BUCKET'/comprobantes/*"]}]}'
POLICY[post-confirmation]='{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["cognito-idp:AdminAddUserToGroup"],"Resource":["arn:aws:cognito-idp:'$REGION':'$ACCOUNT':userpool/*"]}]}'
FUNCS="ingest-telemetry get-shipments get-telemetry generate-receipt post-confirmation"
NEW_ROLE=0
for fn in $FUNCS; do
  if ! quiet aws iam get-role --role-name $P-$fn-role; then
    aws iam create-role --role-name $P-$fn-role --assume-role-policy-document "$TRUST" --query Role.Arn --output text
    aws iam attach-role-policy --role-name $P-$fn-role --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
    NEW_ROLE=1
  fi
  aws iam put-role-policy --role-name $P-$fn-role --policy-name permisos-$fn --policy-document "${POLICY[$fn]}"
done
[ $NEW_ROLE = 1 ] && { echo "Esperando propagación de los roles..."; sleep 15; }

echo "== 4. Funciones Lambda (Python 3.12, mismo paquete con arquitectura por capas) =="
rm -f /tmp/$P.zip
(cd src && zip -qr /tmp/$P.zip agrotrack -x '*__pycache__*')
declare -A HANDLER=(
  [ingest-telemetry]=agrotrack.handlers.telemetry_ingest.lambda_handler
  [get-shipments]=agrotrack.handlers.shipments.lambda_handler
  [get-telemetry]=agrotrack.handlers.telemetry_query.lambda_handler
  [generate-receipt]=agrotrack.handlers.receipt_worker.lambda_handler
  [post-confirmation]=agrotrack.handlers.post_confirmation.lambda_handler
)
ENV='{"Variables":{"DEVICES_TABLE":"'$P'-devices","SHIPMENTS_TABLE":"'$P'-shipments","TELEMETRY_TABLE":"'$P'-telemetry","ALERTS_TABLE":"'$P'-alerts","RECEIPTS_BUCKET":"'$BUCKET'","DEFAULT_GROUP":"OPERADOR","ALLOWED_ORIGINS":"'$ALLOWED_ORIGINS'"}}'
for fn in $FUNCS; do
  if quiet aws lambda get-function --function-name $P-$fn; then
    aws lambda update-function-code --function-name $P-$fn --zip-file fileb:///tmp/$P.zip --query LastModified --output text
    aws lambda wait function-updated-v2 --function-name $P-$fn
    aws lambda update-function-configuration --function-name $P-$fn --runtime python3.12 --handler ${HANDLER[$fn]} \
      --environment "$ENV" --query '[FunctionName,Handler]' --output text
  else
    aws lambda create-function --function-name $P-$fn --runtime python3.12 --handler ${HANDLER[$fn]} \
      --role arn:aws:iam::$ACCOUNT:role/$P-$fn-role --zip-file fileb:///tmp/$P.zip --timeout 15 --memory-size 256 \
      --environment "$ENV" --query '[FunctionName,Handler]' --output text
    aws lambda wait function-active-v2 --function-name $P-$fn
  fi
  aws lambda wait function-updated-v2 --function-name $P-$fn
done

echo "== 5. Amazon Cognito: grupo de usuarios, cliente web y roles =="
POOL_ID=$(aws cognito-idp list-user-pools --max-results 60 --query "UserPools[?Name=='$P-users'].Id | [0]" --output text)
if [ "$POOL_ID" = "None" ]; then
  POOL_ID=$(aws cognito-idp create-user-pool --pool-name $P-users \
    --username-attributes email --auto-verified-attributes email \
    --policies 'PasswordPolicy={MinimumLength=8,RequireUppercase=true,RequireLowercase=true,RequireNumbers=true,RequireSymbols=false}' \
    --account-recovery-setting 'RecoveryMechanisms=[{Priority=1,Name=verified_email}]' \
    --lambda-config PostConfirmation=arn:aws:lambda:$REGION:$ACCOUNT:function:$P-post-confirmation \
    --query UserPool.Id --output text)
fi
quiet aws lambda add-permission --function-name $P-post-confirmation --statement-id cognito-invoke --action lambda:InvokeFunction \
  --principal cognito-idp.amazonaws.com --source-arn arn:aws:cognito-idp:$REGION:$ACCOUNT:userpool/$POOL_ID || true
CLIENT_ID=$(aws cognito-idp list-user-pool-clients --user-pool-id $POOL_ID --query "UserPoolClients[?ClientName=='$P-web'].ClientId | [0]" --output text)
if [ "$CLIENT_ID" = "None" ]; then
  CLIENT_ID=$(aws cognito-idp create-user-pool-client --user-pool-id $POOL_ID --client-name $P-web --no-generate-secret \
    --explicit-auth-flows ALLOW_USER_PASSWORD_AUTH ALLOW_REFRESH_TOKEN_AUTH --prevent-user-existence-errors ENABLED \
    --id-token-validity 60 --access-token-validity 60 --refresh-token-validity 7 \
    --token-validity-units IdToken=minutes,AccessToken=minutes,RefreshToken=days \
    --query UserPoolClient.ClientId --output text)
fi
for g in "ADMIN:Administrador: CRUD completo de envíos" "OPERADOR:Operador: consulta, registro y cambio de estado"; do
  quiet aws cognito-idp create-group --user-pool-id $POOL_ID --group-name "${g%%:*}" --description "${g#*:}" || true
done
echo "User Pool: $POOL_ID · Cliente web: $CLIENT_ID"

echo "== 6. Tarea asíncrona: stream de envíos -> agrotrack-generate-receipt =="
if [ "$(aws lambda list-event-source-mappings --function-name $P-generate-receipt --query 'length(EventSourceMappings)' --output text)" = "0" ]; then
  aws lambda create-event-source-mapping --function-name $P-generate-receipt --event-source-arn "$STREAM_ARN" \
    --starting-position LATEST --batch-size 10 --maximum-retry-attempts 3 --function-response-types ReportBatchItemFailures \
    --filter-criteria '{"Filters":[{"Pattern":"{\"eventName\":[\"INSERT\"]}"}]}' --query State --output text
fi

echo "== 7. API Gateway (HTTP API): CORS, autorizador JWT y rutas =="
API_ID=$(aws apigatewayv2 get-apis --query "Items[?Name=='$P-api'].ApiId | [0]" --output text)
CORS='{"AllowOrigins":["'${ALLOWED_ORIGINS//,/\",\"}'"],"AllowMethods":["GET","POST","PUT","PATCH","DELETE","OPTIONS"],"AllowHeaders":["content-type","authorization"],"MaxAge":3600}'
if [ "$API_ID" = "None" ]; then
  API_ID=$(aws apigatewayv2 create-api --name $P-api --protocol-type HTTP --cors-configuration "$CORS" --query ApiId --output text)
else
  aws apigatewayv2 update-api --api-id $API_ID --cors-configuration "$CORS" --query ApiId --output text
fi
AUTH_ID=$(aws apigatewayv2 get-authorizers --api-id $API_ID --query "Items[?Name=='cognito-jwt'].AuthorizerId | [0]" --output text)
if [ "$AUTH_ID" = "None" ]; then
  AUTH_ID=$(aws apigatewayv2 create-authorizer --api-id $API_ID --name cognito-jwt --authorizer-type JWT \
    --identity-source '$request.header.Authorization' \
    --jwt-configuration Audience=$CLIENT_ID,Issuer=https://cognito-idp.$REGION.amazonaws.com/$POOL_ID \
    --query AuthorizerId --output text)
fi
declare -A INT
for fn in ingest-telemetry get-shipments get-telemetry; do
  URI=arn:aws:lambda:$REGION:$ACCOUNT:function:$P-$fn
  INT[$fn]=$(aws apigatewayv2 get-integrations --api-id $API_ID --query "Items[?IntegrationUri=='$URI'].IntegrationId | [0]" --output text)
  if [ "${INT[$fn]}" = "None" ]; then
    INT[$fn]=$(aws apigatewayv2 create-integration --api-id $API_ID --integration-type AWS_PROXY --payload-format-version 2.0 \
      --integration-uri $URI --query IntegrationId --output text)
  fi
  quiet aws lambda add-permission --function-name $P-$fn --statement-id apigw-invoke --action lambda:InvokeFunction \
    --principal apigateway.amazonaws.com --source-arn "arn:aws:execute-api:$REGION:$ACCOUNT:$API_ID/*/*" || true
done
route () { # "MÉTODO /ruta" función [JWT|NONE]
  local id auth="--authorization-type NONE"
  [ "${3:-JWT}" = JWT ] && auth="--authorization-type JWT --authorizer-id $AUTH_ID"
  id=$(aws apigatewayv2 get-routes --api-id $API_ID --query "Items[?RouteKey=='$1'].RouteId | [0]" --output text)
  if [ "$id" = "None" ]; then
    aws apigatewayv2 create-route --api-id $API_ID --route-key "$1" --target integrations/${INT[$2]} $auth --query RouteKey --output text
  else
    aws apigatewayv2 update-route --api-id $API_ID --route-id $id --target integrations/${INT[$2]} $auth --query RouteKey --output text
  fi
}
route "POST /telemetry" ingest-telemetry NONE   # el dispositivo IoT envía sus lecturas sin sesión de usuario
for rk in "GET /shipments" "POST /shipments" "GET /shipments/{id}" "PUT /shipments/{id}" "DELETE /shipments/{id}" \
          "PATCH /shipments/{id}/status" "GET /shipments/{id}/receipt" "GET /devices" "GET /alerts"; do
  route "$rk" get-shipments
done
route "GET /shipments/{id}/latest" get-telemetry
route "GET /shipments/{id}/telemetry" get-telemetry
quiet aws apigatewayv2 get-stage --api-id $API_ID --stage-name prod || \
  aws apigatewayv2 create-stage --api-id $API_ID --stage-name prod --auto-deploy --query StageName --output text

API_URL="https://$API_ID.execute-api.$REGION.amazonaws.com/prod"
cat > outputs.env <<EOF
VITE_API_GATEWAY_URL=$API_URL
VITE_COGNITO_REGION=$REGION
VITE_COGNITO_USER_POOL_ID=$POOL_ID
VITE_COGNITO_CLIENT_ID=$CLIENT_ID
EOF
echo "Backend listo. Variables para el frontend (backend/outputs.env):"; cat outputs.env
