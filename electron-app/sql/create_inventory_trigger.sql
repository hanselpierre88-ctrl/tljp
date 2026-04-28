-- Function to calculate total stock for material
CREATE OR REPLACE FUNCTION calculate_material_total_stock()
RETURNS TRIGGER AS $$
BEGIN
  NEW.total_stock := NEW.stock_p1 + NEW.stock_p2 + NEW.receive_po_grn - NEW.outgoing_production + NEW.return_stock;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate total stock for product
CREATE OR REPLACE FUNCTION calculate_product_total_stock()
RETURNS TRIGGER AS $$
BEGIN
  NEW.total_stock := NEW.stock_p1 + NEW.stock_p2 + NEW.receive_po_grn - NEW.outgoing_production + NEW.return_stock;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop existing triggers if any
DROP TRIGGER IF EXISTS trigger_calculate_material_total ON inventory_material;
DROP TRIGGER IF EXISTS trigger_calculate_product_total ON inventory_product;

-- Create triggers
CREATE TRIGGER trigger_calculate_material_total
BEFORE INSERT OR UPDATE ON inventory_material
FOR EACH ROW
EXECUTE FUNCTION calculate_material_total_stock();

CREATE TRIGGER trigger_calculate_product_total
BEFORE INSERT OR UPDATE ON inventory_product
FOR EACH ROW
EXECUTE FUNCTION calculate_product_total_stock();
