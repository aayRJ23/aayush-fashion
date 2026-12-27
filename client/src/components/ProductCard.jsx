import React from "react";
import { motion } from "framer-motion";
import { Heart, Eye, Star, Scale, Minus, Plus } from "lucide-react";
import { formatINR } from "../api";

export default function ProductCard({
  product,
  wishlisted,
  compared = false,
  cartQty = 0,
  onToggleCompare,
  onToggleWishlist,
  onAddToCart,
  onUpdateCartQty,
  onQuickView,
  index = 0
}) {
  const defaultSize = product.sizes?.[0] || "One Size";
  const discountPct = product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : 0;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.48, delay: Math.min(index * 0.04, 0.24), ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -6 }}
      className="product-card"
    >
      <div className="product-media">
        <img
          src={product.image}
          alt={product.name}
          style={{ objectPosition: product.imgPos || "center center" }}
          onClick={() => onQuickView(product)}
        />

        <div className="product-badges">
          {product.isNew && <span className="badge-pill new">New</span>}
          {discountPct > 0 && <span className="badge-pill sale">-{discountPct}%</span>}
          {!product.isNew && discountPct === 0 && product.badge && (
            <span className="badge-pill">{product.badge}</span>
          )}
        </div>

        <motion.button
          whileTap={{ scale: 0.8 }}
          className={`wishlist-toggle ${wishlisted ? "active" : ""}`}
          onClick={() => onToggleWishlist(product)}
          aria-label={wishlisted ? "Remove from wishlist" : "Save to wishlist"}
        >
          <Heart size={16} fill={wishlisted ? "currentColor" : "none"} />
        </motion.button>

        {onToggleCompare && (
          <motion.button
            whileTap={{ scale: 0.82 }}
            className={`compare-toggle ${compared ? "active" : ""}`}
            onClick={() => onToggleCompare(product)}
            title={compared ? "Remove from compare" : "Add to compare"}
            aria-label={compared ? "Remove from compare" : "Compare product"}
          >
            <Scale size={14} />
          </motion.button>
        )}

        <div className={`card-hover-actions ${cartQty > 0 ? "always-show" : ""}`}>
          {cartQty > 0 && onUpdateCartQty ? (
            <div className="card-inline-stepper" role="group" aria-label={`Quantity for ${product.name}`}>
              <button
                type="button"
                onClick={() => onUpdateCartQty(product.id, defaultSize, -1)}
                aria-label="Decrease quantity"
              >
                <Minus size={14} />
              </button>
              <span>{cartQty}</span>
              <button
                type="button"
                onClick={() => onUpdateCartQty(product.id, defaultSize, 1)}
                aria-label="Increase quantity"
              >
                <Plus size={14} />
              </button>
            </div>
          ) : (
            <button
              className="quick-add-btn"
              onClick={() => onAddToCart(product, defaultSize, 1)}
            >
              Add to Bag
            </button>
          )}
          <button
            className="quick-view-btn"
            onClick={() => onQuickView(product)}
            aria-label={`Quick view ${product.name}`}
          >
            <Eye size={16} />
          </button>
        </div>
      </div>

      <div className="product-info">
        <div className="product-meta">
          <span className="product-cat">{product.category}</span>
          <span className="product-rating">
            <Star size={12} fill="#d49b35" color="#d49b35" />
            {Number(product.rating).toFixed(1)}
          </span>
        </div>

        <h3 className="product-name" onClick={() => onQuickView(product)}>
          {product.name}
        </h3>

        <div className="product-price-row">
          <span className="price-current">{formatINR(product.price)}</span>
          {product.originalPrice && (
            <span className="price-original">{formatINR(product.originalPrice)}</span>
          )}
          {discountPct > 0 && <span className="price-off">{discountPct}% off</span>}
        </div>

        {cartQty > 0 && onUpdateCartQty ? (
          <div className="mobile-inline-stepper" role="group" aria-label={`Quantity for ${product.name}`}>
            <button
              type="button"
              onClick={() => onUpdateCartQty(product.id, defaultSize, -1)}
              aria-label="Decrease quantity"
            >
              <Minus size={14} />
            </button>
            <span>{cartQty} in Bag</span>
            <button
              type="button"
              onClick={() => onUpdateCartQty(product.id, defaultSize, 1)}
              aria-label="Increase quantity"
            >
              <Plus size={14} />
            </button>
          </div>
        ) : (
          <button
            className="mobile-add-btn"
            onClick={() => onAddToCart(product, defaultSize, 1)}
          >
            Add to Bag
          </button>
        )}
      </div>
    </motion.article>
  );
}
