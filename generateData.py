import random
import pandas as pd
import xml.etree.ElementTree as ET

# ------------------------------
# 1️⃣ Generate sample data
# ------------------------------
NUM_RECORDS = 1000

wilayas = ['Alger', 'Oran', 'Constantine', 'Annaba', 'Blida']
categories = ['Tech', 'Fashion', 'Food', 'Home', 'Sports']
products = ['Laptop', 'Smartphone', 'T-shirt', 'Shoes', 'Headphones', 'Book', 'Watch']

data = []

for i in range(1, NUM_RECORDS + 1):
    record = {
        'id': i,
        'wilaya': random.choice(wilayas),
        'product': random.choice(products),
        'amount': random.randint(1000, 100000),  # Algerian Dinar
        'date': f"2024-{random.randint(1,12):02d}-{random.randint(1,28):02d}",
        'category': random.choice(categories),
        'customer_age': random.randint(18, 75)
    }
    data.append(record)

# Convert to pandas DataFrame
df = pd.DataFrame(data)

# ------------------------------
# 2️⃣ Export CSV
# ------------------------------
df.to_csv('algerian_ecommerce.csv', index=False)
print("✅ CSV file generated: algerian_ecommerce.csv")

# ------------------------------
# 3️⃣ Export Excel
# ------------------------------
df.to_excel('algerian_ecommerce.xlsx', index=False)
print("✅ Excel file generated: algerian_ecommerce.xlsx")

# ------------------------------
# 4️⃣ Export XML
# ------------------------------
root = ET.Element('transactions')

for row in data:
    transaction = ET.SubElement(root, 'transaction')
    for key, value in row.items():
        elem = ET.SubElement(transaction, key)
        elem.text = str(value)

tree = ET.ElementTree(root)
tree.write('algerian_ecommerce.xml', encoding='utf-8', xml_declaration=True)
print("✅ XML file generated: algerian_ecommerce.xml")
