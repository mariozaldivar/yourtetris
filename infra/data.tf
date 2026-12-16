# Tabla única (docs/spec/06-modelo-de-datos.md).
resource "aws_dynamodb_table" "main" {
  name                        = "yourtetris-main"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "pk"
  range_key                   = "sk"
  deletion_protection_enabled = true

  dynamic "attribute" {
    for_each = { pk = "S", sk = "S", gsi1pk = "S", gsi1sk = "S", gsi2pk = "S", gsi2sk = "N" }

    content {
      name = attribute.key
      type = attribute.value
    }
  }

  global_secondary_index {
    name            = "byUser"
    projection_type = "ALL"

    key_schema {
      attribute_name = "gsi1pk"
      key_type       = "HASH"
    }

    key_schema {
      attribute_name = "gsi1sk"
      key_type       = "RANGE"
    }
  }

  global_secondary_index {
    name               = "ranking"
    projection_type    = "INCLUDE"
    non_key_attributes = ["nickname", "lines", "level", "finishedAt"]

    key_schema {
      attribute_name = "gsi2pk"
      key_type       = "HASH"
    }

    key_schema {
      attribute_name = "gsi2sk"
      key_type       = "RANGE"
    }
  }

  # Solo limpia partidas abandonadas: el código siempre compara expiresAt.
  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }
}
