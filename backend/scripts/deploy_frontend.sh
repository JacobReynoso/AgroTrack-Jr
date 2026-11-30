#!/bin/bash
# AgroTrack - compilación y despliegue del front-end en S3 privado + CloudFront (OAC)
# Uso: ./backend/scripts/deploy_frontend.sh  (requiere backend/api_url.txt generado por deploy_backend.sh)
set -euo pipefail
export AWS_DEFAULT_REGION=us-east-2
P=agrotrack
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET=$P-frontend-$ACCOUNT
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
API_URL=$(cat "$ROOT/backend/api_url.txt")
API_ID=$(echo "$API_URL" | cut -d/ -f3 | cut -d. -f1)
cd "$ROOT/frontend"

echo "== 1. Compilación (npm run build) =="
echo "VITE_API_GATEWAY_URL=$API_URL" > .env.production
npm install --no-audit --no-fund
npm run build
ls -lh dist dist/assets

echo "== 2. Bucket S3 privado =="
aws s3api create-bucket --bucket $BUCKET --create-bucket-configuration LocationConstraint=us-east-2 --query Location --output text
aws s3api put-public-access-block --bucket $BUCKET --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3 sync dist/ s3://$BUCKET/ --delete

echo "== 3. CloudFront con Origin Access Control =="
OAC_ID=$(aws cloudfront create-origin-access-control --origin-access-control-config \
  "Name=$P-oac,Description=OAC para $BUCKET,SigningProtocol=sigv4,SigningBehavior=always,OriginAccessControlOriginType=s3" \
  --query OriginAccessControl.Id --output text)
cat > /tmp/cf.json <<EOF
{
  "CallerReference": "$P-$(date +%s)",
  "Comment": "AgroTrack - panel web",
  "Enabled": true,
  "DefaultRootObject": "index.html",
  "PriceClass": "PriceClass_100",
  "Origins": {"Quantity": 1, "Items": [{
    "Id": "s3-$BUCKET",
    "DomainName": "$BUCKET.s3.us-east-2.amazonaws.com",
    "OriginAccessControlId": "$OAC_ID",
    "S3OriginConfig": {"OriginAccessIdentity": ""}
  }]},
  "DefaultCacheBehavior": {
    "TargetOriginId": "s3-$BUCKET",
    "ViewerProtocolPolicy": "redirect-to-https",
    "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",
    "Compress": true,
    "AllowedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]}
  },
  "CustomErrorResponses": {"Quantity": 2, "Items": [
    {"ErrorCode": 403, "ResponsePagePath": "/index.html", "ResponseCode": "200", "ErrorCachingMinTTL": 10},
    {"ErrorCode": 404, "ResponsePagePath": "/index.html", "ResponseCode": "200", "ErrorCachingMinTTL": 10}
  ]}
}
EOF
read DIST_ID CF_DOMAIN < <(aws cloudfront create-distribution --distribution-config file:///tmp/cf.json \
  --query 'Distribution.[Id,DomainName]' --output text)

echo "== 4. Política del bucket: solo lectura desde la distribución =="
cat > /tmp/policy.json <<EOF
{"Version":"2012-10-17","Statement":[{"Sid":"AllowCloudFrontOAC","Effect":"Allow",
 "Principal":{"Service":"cloudfront.amazonaws.com"},"Action":"s3:GetObject","Resource":"arn:aws:s3:::$BUCKET/*",
 "Condition":{"StringEquals":{"AWS:SourceArn":"arn:aws:cloudfront::$ACCOUNT:distribution/$DIST_ID"}}}]}
EOF
aws s3api put-bucket-policy --bucket $BUCKET --policy file:///tmp/policy.json

echo "== 5. CORS de la API: dominio de CloudFront y servidor local de desarrollo =="
aws apigatewayv2 update-api --api-id $API_ID --cors-configuration \
  '{"AllowOrigins":["https://'$CF_DOMAIN'","http://localhost:5173"],"AllowMethods":["GET","POST","PATCH","OPTIONS"],"AllowHeaders":["content-type"],"MaxAge":3600}' \
  --query CorsConfiguration --output json
echo "Actualice ALLOWED_ORIGINS de las Lambdas con https://$CF_DOMAIN si no lo incluyó al desplegar el backend."

echo "$DIST_ID https://$CF_DOMAIN" > "$ROOT/backend/cloudfront.txt"
echo "Distribución $DIST_ID creada: https://$CF_DOMAIN (tarda unos minutos en desplegarse)"
