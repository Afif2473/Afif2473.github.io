"""Visitor counter for the portfolio (arrows B2-B3 in the diagram).

POST /api/visits -> adds 1 and returns the new total
GET  /api/visits -> returns the total without changing it
"""
import json
import os

import boto3

# Created once per container, outside the handler: AWS reuses warm containers,
# so later invocations skip the setup cost.
TABLE = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
KEY = {"id": "visits"}  # the whole counter is a single item


def handler(event, context):
    method = event["requestContext"]["http"]["method"]  # payload format 2.0 (HTTP API)

    if method == "POST":
        # ADD is atomic: two visitors at the same moment both get counted,
        # unlike "read the number, add 1, write it back". It also creates
        # the item the first time. "count" is a DynamoDB reserved word,
        # hence the #c placeholder.
        item = TABLE.update_item(
            Key=KEY,
            UpdateExpression="ADD #c :one",
            ExpressionAttributeNames={"#c": "count"},
            ExpressionAttributeValues={":one": 1},
            ReturnValues="UPDATED_NEW",
        )["Attributes"]
    else:
        item = TABLE.get_item(Key=KEY).get("Item", {})

    return {
        "statusCode": 200,
        "headers": {"Content-Type": "application/json", "Cache-Control": "no-store"},
        # DynamoDB returns numbers as Decimal, which json can't serialize: convert to int.
        "body": json.dumps({"count": int(item.get("count", 0))}),
    }