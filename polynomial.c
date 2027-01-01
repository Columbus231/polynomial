
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <limits.h>

struct node
{
    float coeff;
    int exp;
    struct node *next;
};

typedef struct node NODE;

typedef struct
{
    NODE *head;
} Polynomial;

// Create a new node
NODE *createNode(float c, int e)
{
    NODE *n = (NODE *)malloc(sizeof(NODE));

    if (n == NULL)
    {
        printf("Memory allocation failed\n");
        exit(1);
    }

    n->coeff = c;
    n->exp = e;
    n->next = NULL;

    return n;
}

// Insert term in descending order
void insertTerm(Polynomial *p, float c, int e)
{
    if (c == 0)
        return;

    NODE *prev = NULL;
    NODE *cur = p->head;

    while (cur != NULL && cur->exp > e)
    {
        prev = cur;
        cur = cur->next;
    }

    // If exponent already exists
    if (cur != NULL && cur->exp == e)
    {
        cur->coeff = cur->coeff + c;

        // Delete node if coefficient becomes zero
        if (cur->coeff == 0)
        {
            if (prev == NULL)
                p->head = cur->next;
            else
                prev->next = cur->next;

            free(cur);
        }

        return;
    }

    // Create and insert new node
    NODE *n = createNode(c, e);

    n->next = cur;

    if (prev == NULL)
        p->head = n;
    else
        prev->next = n;
}

// Display polynomial
void displayPolynomial(Polynomial *p)
{
    NODE *t = p->head;

    if (t == NULL)
    {
        printf("0\n");
        return;
    }

    while (t != NULL)
    {
        if (t != p->head)
        {
            if (t->coeff > 0)
                printf(" + ");
            else
                printf(" - ");
        }
        else if (t->coeff < 0)
        {
            printf("-");
        }

        float c = fabsf(t->coeff);

        if (t->exp == 0)
            printf("%g", c);
        else
        {
            if (c != 1)
                printf("%g", c);

            printf("x");

            if (t->exp != 1)
                printf("^%d", t->exp);
        }

        t = t->next;
    }

    printf("\n");
}

// Add two polynomials
Polynomial addPolynomials(Polynomial *p, Polynomial *q)
{
    Polynomial r = {NULL};

    NODE *a = p->head;
    NODE *b = q->head;

    while (a != NULL && b != NULL)
    {
        if (a->exp > b->exp)
        {
            insertTerm(&r, a->coeff, a->exp);
            a = a->next;
        }
        else if (b->exp > a->exp)
        {
            insertTerm(&r, b->coeff, b->exp);
            b = b->next;
        }
        else
        {
            insertTerm(&r, a->coeff + b->coeff, a->exp);
            a = a->next;
            b = b->next;
        }
    }

    while (a != NULL)
    {
        insertTerm(&r, a->coeff, a->exp);
        a = a->next;
    }

    while (b != NULL)
    {
        insertTerm(&r, b->coeff, b->exp);
        b = b->next;
    }

    return r;
}

// Multiply two polynomials
Polynomial multiplyPolynomials(Polynomial *p, Polynomial *q)
{
    Polynomial r = {NULL};

    NODE *a, *b;

    for (a = p->head; a != NULL; a = a->next)
    {
        for (b = q->head; b != NULL; b = b->next)
        {
            float c = a->coeff * b->coeff;
            int e = a->exp + b->exp;

            insertTerm(&r, c, e);
        }
    }

    return r;
}

// Evaluate polynomial
float evaluatePolynomial(Polynomial *p, float x)
{
    float sum = 0;

    NODE *t = p->head;

    while (t != NULL)
    {
        sum = sum + t->coeff * powf(x, t->exp);
        t = t->next;
    }

    return sum;
}

// Count terms
int countTerms(Polynomial *p)
{
    int count = 0;

    NODE *t = p->head;

    while (t != NULL)
    {
        count++;
        t = t->next;
    }

    return count;
}

// Free memory
void freePolynomial(Polynomial *p)
{
    NODE *t;

    while (p->head != NULL)
    {
        t = p->head;
        p->head = p->head->next;
        free(t);
    }
}

int readPolynomial(Polynomial *polynomial, const char *name, int maxExponent)
{
    int count;

    fprintf(stderr, "Enter number of terms in %s: ", name);
    if (scanf("%d", &count) != 1 || count < 0)
    {
        fprintf(stderr, "Invalid term count for %s\n", name);
        return 0;
    }

    for (int i = 0; i < count; i++)
    {
        float coefficient;
        int exponent;

        fprintf(stderr, "Enter coefficient and exponent for %s term %d: ", name, i + 1);
        if (scanf("%f %d", &coefficient, &exponent) != 2)
        {
            fprintf(stderr, "Invalid term for %s\n", name);
            return 0;
        }
        if (exponent < -maxExponent || exponent > maxExponent)
        {
            fprintf(stderr, "Exponent is too large for safe multiplication across all polynomials\n");
            return 0;
        }

        insertTerm(polynomial, coefficient, exponent);
    }

    return 1;
}

int main()
{
    int polynomialCount;
    fprintf(stderr, "Enter number of polynomials: ");
    if (scanf("%d", &polynomialCount) != 1 || polynomialCount < 1 || polynomialCount > 10000)
    {
        fprintf(stderr, "Number of polynomials must be between 1 and 10000\n");
        return 1;
    }

    Polynomial *polynomials = calloc((size_t)polynomialCount, sizeof(Polynomial));
    if (polynomials == NULL)
    {
        fprintf(stderr, "Memory allocation failed\n");
        return 1;
    }

    Polynomial sum = {NULL};
    Polynomial product = {NULL};
    insertTerm(&product, 1, 0);

    for (int i = 0; i < polynomialCount; i++)
    {
        char name[32];
        snprintf(name, sizeof(name), "P%d", i + 1);
        int maxExponent = INT_MAX / polynomialCount;
        if (!readPolynomial(&polynomials[i], name, maxExponent))
        {
            for (int j = 0; j <= i; j++)
                freePolynomial(&polynomials[j]);
            freePolynomial(&sum);
            freePolynomial(&product);
            free(polynomials);
            return 1;
        }

        Polynomial nextSum = addPolynomials(&sum, &polynomials[i]);
        Polynomial nextProduct = multiplyPolynomials(&product, &polynomials[i]);
        freePolynomial(&sum);
        freePolynomial(&product);
        sum = nextSum;
        product = nextProduct;
    }

    for (int i = 0; i < polynomialCount; i++)
    {
        printf("P%d = ", i + 1);
        displayPolynomial(&polynomials[i]);
    }

    printf("\nSUM = ");
    displayPolynomial(&sum);
    printf("PRODUCT = ");
    displayPolynomial(&product);
    printf("\nSUM(2) = %g\n", evaluatePolynomial(&sum, 2));
    printf("PRODUCT(2) = %g\n", evaluatePolynomial(&product, 2));

    for (int i = 0; i < polynomialCount; i++)
    {
        printf("Number of terms in P%d = %d\n", i + 1, countTerms(&polynomials[i]));
        freePolynomial(&polynomials[i]);
    }
    free(polynomials);
    freePolynomial(&sum);
    freePolynomial(&product);

    return 0;
}
