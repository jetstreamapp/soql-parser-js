---
sidebar_position: 3
---

# API

## Core

### ParseQuery

Parse a SOQL query string into a Query data structure.

`function parseQuery(soql: string, options?: ParseQueryConfig): Query`

**ParseQueryConfig**

- `allowPartialQuery?: boolean;` - If provided, you can provide an incomplete soql query. This is useful if you need to parse WHERE clauses, for example. Subqueries are required to be valid.
- `allowApexBindVariables?: boolean;` - Determines if apex variables are allowed in parsed query. Example: `WHERE Id IN :accountIds`. Only simple Apex is supported. Function calls are not supported. (e.x. `accountMap.keyset()` is not supported)
- `ignoreParseErrors?: boolean;` - If set to true, then queries with partially invalid syntax will still be parsed, but any clauses with invalid parts will be omitted. The SELECT clause and FROM clause must always be valid, but all other clauses can contain invalid parts. Lexical errors (an unterminated string literal or comment, or an unexpected character) and nesting deeper than 100 levels always throw. The returned query may therefore not represent the whole input, so do not treat it as a validated copy of the original text.
- `logErrors?: boolean;` - If true, parsing and lexing errors will be logged to the console.

### ComposeQuery

`function composeQuery(soql: Query, config?: Partial<SoqlComposeConfig>): string`

- `format?: boolean` - Apply formatting to the composed query. This will result in a multi-line soql statement.
- `formatOptions?: FormatOptions` - Only applies if `format` is set to true. Options to apply to the formatter.
  - `numIndent: number` - Number of times `indentString` is repeated for each level of indentation. Defaults to `1`, capped at `32`.
  - `indentString: string` - The string used for one unit of indentation. Defaults to a tab (`'\t'`). e.g. `{ indentString: ' ', numIndent: 2 }` indents with two spaces per level. Must be whitespace only (spaces and/or tabs) and at most 32 characters; other values are ignored.
  - `fieldMaxLineLength: number` - Number of characters before wrapping fields (also applies to GROUP BY and ORDER BY items and to value lists in WHERE / HAVING conditions such as `Id IN (...)`, which put every value on its own line when they do not fit). Defaults to `60`.
  - `fieldSubqueryParensOnOwnLine: boolean` - If true and the query includes a subquery, parentheses will be on their own line .
  - `whereClauseOperatorsIndented: boolean` - **Deprecated** - this is always applied and the option is ignored.
  - `newLineAfterKeywords: boolean` - If true, a new line will be inserted after keywords
  - `logging: boolean` - **Deprecated** - this is ignored and will be removed in a future version.
- `autoCompose?: boolean` - (superseded by `allowPartialQuery`, you normally don't need to change this setting.) If you need to compose just part of a query, you can create your own instance of the Compose class and set this to false, then call any methods that you need to just for what you would like to turn into a SOQL query.
- `logging?: boolean` - Print out logging statements to the console about the format operation.

### IsQueryValid

Return a boolean if the query was able to be parsed. Same options as `parseQuery`.

`function isQueryValid(soql: string, options?: ParseQueryConfig): boolean`

### FormatQuery

Format a provided query. This parses the query then composes the query again to apply formatting.

`function formatQuery(soql: string, formatOptions?: FormatOptions, parseOptions?: ParseQueryConfig): string`

## Utility

Refer to the [playground](/playground) for usage examples.

#### `getFlattenedFields(value)`

Turn a query object into a list of fields using dot notation. This is useful if you want to flatten a Salesforce record and display in a table, this function will provide the fields based on the query.

#### `getField(value)`

Helper function easily get a a field for a compose function

`function getField(input: string | ComposeFieldInput): SoqlModels.FieldType`

```typescript
const soqlQuery: Query = {
  fields: [
    getField('Id'),
    getField('Name'),
    getField({
      functionName: 'FORMAT',
      parameters: 'Amount',
      alias: 'MyFormattedAmount',
    }),
    getField({ subquery: oppLineItemsSubquery }),
  ],
  sObject: 'Opportunity',
  where: {
    left: {
      field: 'CreatedDate',
      operator: '>',
      value: 'LAST_N_YEARS:1',
    },
    operator: 'AND',
    right: {
      left: {
        field: 'StageName',
        operator: '=',
        value: 'Closed Won',
        // literalType is optional, but if set to STRING and our value is not already a single well-formed string literal wrapped in "'", it will be escaped and wrapped
        // All other literalType values are ignored when composing a query
        literalType: 'STRING',
      },
    },
  },
  limit: 150,
};
```

#### Other utility functions

The following functions are generally useful for typescript type narrowing.

These are used internally in the compose function but can be used to aid in processing a query object.

- `hasAlias(value)`
- `isSubquery(value)`
- `isFieldSubquery(value)`
- `isFormulaFunction(value)`
- `isWhereClauseWithRightCondition(value)`
- `isHavingClauseWithRightCondition(value)`
- `isWhereOrHavingClauseWithRightCondition(value)`
- `isValueCondition(value)`
- `isValueWithDateLiteralCondition(value)`
- `isValueWithDateNLiteralCondition(value)`
- `isValueFunctionCondition(value)`
- `isNegationCondition(value)`
- `isValueQueryCondition(value)`
- `isOrderByField(value)`
- `isOrderByFn(value)`
- `isGroupByField(value)`
- `isGroupByFn(value)`
