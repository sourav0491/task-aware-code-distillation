function validateToken(token: string | null) {
    if (!token) return false;
    return decodeJWT(token);
}

function decodeJWT(token: string) {
    return parsePayload(token);
}

function parsePayload(token: string) {
    return { user: "admin" };
}

function unusedFunction() {
    console.log("This is bloat");
}

function unusedFunction1() {
    console.log("This is bloat");
}

function unusedFunction2() {
    console.log("This is bloat");
}

function unusedFunction3() {
    console.log("This is bloat");
}

function unusedFunction4() {
    console.log("This is bloat");
}

function unusedFunction5() {
    console.log("This is bloat");
}

function unusedFunction6() {
    console.log("This is bloat");
}

function unusedFunction7() {
    console.log("This is bloat");
}

function unusedFunction8() {
    console.log("This is bloat");
}

function unusedFunction9() {
    console.log("This is bloat");
}

function unusedFunction10() {
    console.log("This is bloat");
}