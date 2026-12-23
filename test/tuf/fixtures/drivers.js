"use strict";
/**
 * Hand-written judge drivers in the styles the site uses. Every driver calls
 * `new Solution().solve(...)` and prints a lone "~" after each test case.
 * `MARKER` is the comment the site puts where the user's code belongs; most
 * real drivers do not have it.
 */
const MARKER = "//Position this line where user code will be pasted.";
const PYTHON_MARKER = "#//Position this line where user code will be pasted.";

// --- two integers, each on its own line -------------------------------------

const cppTwoInts = `#include <bits/stdc++.h>
using namespace std;

${MARKER}

int main() {
    int t;
    cin >> t;
    while (t--) {
        int a, b;
        cin >> a >> b;
        Solution ob;
        cout << ob.solve(a, b) << endl;
        cout << "~" << endl;
    }
    return 0;
}
`;

const cTwoInts = `#include <stdio.h>

${MARKER}

int main() {
    int t;
    scanf("%d", &t);
    while (t--) {
        int a, b;
        scanf("%d %d", &a, &b);
        printf("%d\\n~\\n", solve(a, b));
    }
    return 0;
}
`;

const javaTwoInts = `import java.util.*;

${MARKER}

public class GFG {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int t = sc.nextInt();
        while (t-- > 0) {
            int a = sc.nextInt();
            int b = sc.nextInt();
            System.out.println(new Solution().solve(a, b));
            System.out.println("~");
        }
    }
}
`;

const pythonTwoInts = `#Initial Template for Python 3
${PYTHON_MARKER}

if __name__ == "__main__":
    t = int(input())
    while t > 0:
        a = int(input())
        b = int(input())
        print(Solution().solve(a, b))
        print("~")
        t -= 1
`;

const javascriptTwoInts = `let readline = require('readline');
let rl = readline.createInterface({input : process.stdin, output : process.stdout});
let input = [];
rl.on('line', (line) => { input.push(line.trim()); });

${MARKER}

rl.on('close', () => {
    let t = parseInt(input[0]);
    let index = 1;
    while (t--) {
        let a = parseInt(input[index++]);
        let b = parseInt(input[index++]);
        console.log(new Solution().solve(a, b));
        console.log("~");
    }
});
`;

const csharpTwoInts = `using System;

class GFG {
    static void Main() {
        int t = int.Parse(Console.ReadLine());
        while (t-- > 0) {
            int a = int.Parse(Console.ReadLine());
            int b = int.Parse(Console.ReadLine());
            Console.WriteLine(new Solution().solve(a, b));
            Console.WriteLine("~");
        }
    }
}
`;

// --- an integer and a line of numbers; no marker in any language ------------

const cppIntAndArray = `#include <bits/stdc++.h>
using namespace std;

int main() {
    string line;
    getline(cin, line);
    int t = stoi(line);
    while (t--) {
        getline(cin, line);
        int limit = stoi(line);
        getline(cin, line);
        stringstream ss(line);
        vector<int> arr;
        int number;
        while (ss >> number) arr.push_back(number);
        Solution ob;
        cout << ob.solve(limit, arr) << "\\n~\\n";
    }
    return 0;
}
`;

const javaIntAndArray = `import java.io.*;
import java.util.*;

class GFG {
    public static void main(String[] args) throws IOException {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        int t = Integer.parseInt(br.readLine());
        while (t-- > 0) {
            int limit = Integer.parseInt(br.readLine());
            int[] arr = Arrays.stream(br.readLine().trim().split(" ")).mapToInt(Integer::parseInt).toArray();
            System.out.println(new Solution().solve(limit, arr));
            System.out.println("~");
        }
    }
}
`;

const pythonIntAndArray = `if __name__ == "__main__":
    t = int(input())
    for _ in range(t):
        limit = int(input())
        arr = list(map(int, input().split()))
        print(Solution().solve(limit, arr))
        print("~")
`;

const javascriptIntAndArray = `const lines = require('fs').readFileSync(0, 'utf8').split('\\n');

let t = parseInt(lines[0]);
let index = 1;
setImmediate(() => {
    while (t--) {
        const limit = parseInt(lines[index++]);
        const arr = lines[index++].trim().split(' ').map(Number);
        console.log(new Solution().solve(limit, arr));
        console.log("~");
    }
});
`;

// --- one integer; other common ways to read the test count ------------------

const javaForLoop = `import java.util.*;

class GFG {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int t = Integer.parseInt(sc.nextLine());
        for (int g = 0; g < t; g++) {
            int n = Integer.parseInt(sc.nextLine().trim());
            System.out.println(new Solution().solve(n));
            System.out.println("~");
        }
    }
}
`;

const javascriptForLoop = `process.stdin.resume();
process.stdin.setEncoding('utf-8');
let inputString = '';
let currentLine = 0;
process.stdin.on('data', (chunk) => { inputString += chunk; });
process.stdin.on('end', () => {
    inputString = inputString.trim().split('\\n');
    main();
});
function readLine() { return inputString[currentLine++]; }
function main() {
    let t = parseInt(readLine());
    let i = 0;
    for (; i < t; i++) {
        let n = parseInt(readLine());
        console.log(new Solution().solve(n));
        console.log("~");
    }
}
`;

const pythonSplitLines = `import sys

if __name__ == "__main__":
    data = sys.stdin.read().splitlines()
    t = int(data[0])
    index = 1
    for _ in range(t):
        n = int(data[index])
        index += 1
        print(Solution().solve(n))
        print("~")
`;

const pythonWithoutMainGuard = `t = int(input())

for _ in range(t):
    n = int(input())
    print(Solution().solve(n))
    print("~")
`;

const javaNestedClass = `import java.util.*;

class GFG {
    static class Reader {
        Scanner sc = new Scanner(System.in);
        int next() { return sc.nextInt(); }
    }
    public static void main(String[] args) {
        Reader in = new Reader();
        int t = in.next();
        while (t-- > 0) {
            System.out.println(new Solution().solve(in.next()));
            System.out.println("~");
        }
    }
}
`;

const cppOneInt = `#include <bits/stdc++.h>
using namespace std;

${MARKER}

int main() {
    int t;
    cin >> t;
    while (t--) {
        int n;
        cin >> n;
        Solution ob;
        cout << ob.solve(n) << "\\n~\\n";
    }
}
`;

const cppOneIntSingleRun = cppOneInt.replace("    int t;\n    cin >> t;\n    while (t--) {", "    {");

// --- one line of text --------------------------------------------------------

const pythonText = `${PYTHON_MARKER}

if __name__ == "__main__":
    for _ in range(int(input())):
        print(Solution().solve(input()))
        print("~")
`;

const pythonMatrix = `import json
${PYTHON_MARKER}

if __name__ == "__main__":
    t = int(input())
    for _ in range(t):
        mat = json.loads(input())
        print(*Solution().solve(mat))
        print("~")
`;

module.exports = {
  MARKER,
  PYTHON_MARKER,
  cppTwoInts,
  cTwoInts,
  javaTwoInts,
  pythonTwoInts,
  javascriptTwoInts,
  csharpTwoInts,
  cppIntAndArray,
  javaIntAndArray,
  pythonIntAndArray,
  javascriptIntAndArray,
  javaForLoop,
  javascriptForLoop,
  pythonSplitLines,
  pythonWithoutMainGuard,
  javaNestedClass,
  cppOneInt,
  cppOneIntSingleRun,
  pythonText,
  pythonMatrix
};
