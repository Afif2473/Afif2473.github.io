resource "aws_dynamodb_table" "visits" {
  name         = "${var.project}-visits"
  billing_mode = "PAY_PER_REQUEST" # pay per read/write, nothing when idle
  hash_key     = "id"

  # Only key attributes are declared. "count" is added by the Lambda; DynamoDB is schemaless.
  attribute {
    name = "id"
    type = "S"
  }
}
