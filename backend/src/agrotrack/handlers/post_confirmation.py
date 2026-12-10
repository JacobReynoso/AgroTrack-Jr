"""Lambda agrotrack-post-confirmation: disparador de Amazon Cognito.

Cuando un usuario confirma su registro, se le asigna el rol por defecto (grupo OPERADOR).
El rol ADMIN solo lo asigna un administrador desde la consola o la CLI.
"""
import boto3

from agrotrack.config import settings

_cognito = boto3.client("cognito-idp")


def lambda_handler(event, context):
    if event.get("triggerSource") == "PostConfirmation_ConfirmSignUp":
        _cognito.admin_add_user_to_group(
            UserPoolId=event["userPoolId"], Username=event["userName"], GroupName=settings.DEFAULT_GROUP
        )
    return event
